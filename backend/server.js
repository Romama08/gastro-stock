import express from 'express';
import cors from 'cors';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { forecast, plan } from './algorithms.js';
dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());
const db = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    dateStrings: true,
    ssl: process.env.DB_SSL === 'true'
        ? { rejectUnauthorized: true }
        : undefined
});
const secret = process.env.JWT_SECRET;
if(!secret || secret.length < 16)
    throw Error('Set JWT_SECRET (16+ characters)');
const wrap = f => (req, res, next) => Promise.resolve(f(req, res)).catch(next);
const rows = async (sql, args = []) => (await db.execute(sql, args))[0];
const fail = m => {
    throw Object.assign(Error(m), { status: 400 });
};
const positive = v => {
    const n = Number(v);
    if(!Number.isFinite(n) || n <= 0)
        fail('Кількість має бути додатною');
    return n;
};
app.post('/api/login', wrap(async (req, res) => {
    const [u] = await rows('SELECT * FROM users WHERE email=?', [req.body.email]);
    if(!u || !await bcrypt.compare(req.body.password || '', u.password))
        return res.status(401).json({ error: 'Невірні дані' });
    res.json({ token: jwt.sign({ id: u.id, role: u.role }, secret, { expiresIn: '8h' }), role: u.role });
}));
app.use('/api', (req, res, next) => {
    try {

        req.user = jwt.verify(req.headers.authorization?.split(' ')[1] || '', secret);

        next();

    }
    catch {

        res.status(401).json({ error: 'Увійдіть у систему' });

    }
});
app.use('/api', (req, res, next) => {
    if(req.method !== 'GET' && req.user.role === 'EMPLOYEE' && req.path !== '/sales')
        return res.status(403).json({ error: 'Недостатньо прав' });
    next();
});
const lists = {
    ingredients: 'SELECT i.*,COALESCE(SUM(CASE WHEN b.expiry>=CURRENT_DATE THEN b.quantity ELSE 0 END),0) stock FROM ingredients i LEFT JOIN batches b ON b.ingredient_id=i.id GROUP BY i.id',
    dishes: 'SELECT * FROM dishes',
    recipes: 'SELECT r.*,d.name dish,i.name ingredient FROM recipes r JOIN dishes d ON d.id=r.dish_id JOIN ingredients i ON i.id=r.ingredient_id',
    batches: 'SELECT b.*,i.name ingredient FROM batches b JOIN ingredients i ON i.id=b.ingredient_id ORDER BY expiry',
    sales: 'SELECT s.*,d.name dish FROM sales s JOIN dishes d ON d.id=s.dish_id ORDER BY created DESC',
    waste: "SELECT m.*,i.name ingredient FROM movements m JOIN batches b ON b.id=m.batch_id JOIN ingredients i ON i.id=b.ingredient_id WHERE sale_id IS NULL ORDER BY created DESC"
};
for(const [name, sql] of Object.entries(lists))
    app.get('/api/' + name, wrap(async (req, res) => res.json(await rows(sql))));
const inserts = {
    ingredients: ['name', 'unit', 'min_stock'],
    dishes: ['name', 'price'],
    recipes: ['dish_id', 'ingredient_id', 'quantity'],
    batches: [
        'ingredient_id',
        'quantity',
        'cost',
        'expiry',
        'supplier',
        'initial_quantity',
        'received'
    ]
};
for(const [name, fields] of Object.entries(inserts))
    app.post('/api/' + name, wrap(async (req, res) => {
        const b = req.body;
        if(name === 'batches') {
    b.initial_quantity = b.quantity;
    const [clock] = await rows('SELECT CURRENT_DATE today');
    b.received = clock.today;
}
        if('quantity' in b)
            positive(b.quantity);
        for(const k of ['name', 'unit', 'supplier'])
            if(k in b && !String(b[k]).trim())
                fail('Заповніть текстові поля');
        if(name === 'batches' && (!/^\d{4}-\d{2}-\d{2}$/.test(b.expiry) || b.expiry < new Date().toISOString().slice(0, 10)))
            fail('Некоректний строк придатності');
        for(const k of ['cost', 'price', 'min_stock'])
            if(k in b && (!Number.isFinite(Number(b[k])) || Number(b[k]) < 0))
                fail('Некоректне число');
        await rows(`INSERT INTO ${name} (${fields.join(',')}) VALUES (${fields.map(() => '?').join(',')})`, fields.map(k => b[k] ?? null));
        res.json({ ok: true });
    }));
// Редагуються лише довідники; історичні операції незмінні.
for(const name of ['ingredients', 'dishes', 'recipes']) {

    const keys = name === 'recipes' ? ['dish_id', 'ingredient_id'] : ['id'];

    const where = keys.map(k => k + '=?').join(' AND ');

    const fields = name === 'ingredients' ? ['name', 'min_stock'] : name === 'dishes' ? ['name', 'price'] : ['quantity'];

    app.patch('/api/' + name, wrap(async (req, res) => {
        const { original, values } = req.body;
        for(const k of fields) {

            if(k === 'name') {

                if(!String(values[k] || '').trim())
                    fail('Вкажіть назву');

            }
            else if(values[k] === '' || !Number.isFinite(Number(values[k])) || Number(values[k]) < 0 || (k === 'quantity' && Number(values[k]) <= 0))
                fail('Некоректне число');

        }
        await rows(`UPDATE ${name} SET ${fields.map(k => k + '=?').join(',')} WHERE ${where}`, [...fields.map(k => values[k]), ...keys.map(k => original[k])]);
        res.json({ ok: true });
    }));

    app.delete('/api/' + name, wrap(async (req, res) => {
        await rows(`DELETE FROM ${name} WHERE ${where}`, keys.map(k => req.body[k]));
        res.json({ ok: true });
    }));

}
app.get('/api/dashboard', wrap(async (req, res) => {
    const ingredients = await rows(lists.ingredients);
    const batches = await rows(lists.batches);
    const sales = await rows('SELECT DATE(created) day,SUM(quantity*price) revenue,SUM(quantity) portions FROM sales WHERE created>=CURRENT_DATE-INTERVAL 29 DAY GROUP BY DATE(created) ORDER BY day');
    const waste = await rows('SELECT COALESCE(SUM(quantity*cost),0) loss FROM movements WHERE sale_id IS NULL');
    const [clock] = await rows('SELECT CURRENT_DATE today, CURRENT_DATE+INTERVAL 3 DAY soon');
    res.json({
        ingredients,
        batches,
        sales,
        loss: waste[0].loss,
        today: clock.today,
        soon: clock.soon
    });
}));
// Транзакція забезпечує атомарність продажів і списань.
async function transaction(fn) {
    const c = await db.getConnection();
    try {

        await c.beginTransaction();

        await fn(c);

        await c.commit();

    }
    catch(e) {

        await c.rollback();

        throw e;

    }
    finally {

        c.release();

    }
}
// FEFO: першими використовуються партії з найближчим строком придатності.
app.post('/api/sales', wrap(async (req, res) => {
    const q = positive(req.body.quantity);
    if(!Number.isInteger(q))
        fail('Потрібне ціле число');
    await transaction(async (c) => {
        const [[dish]] = await c.execute('SELECT * FROM dishes WHERE id=?', [req.body.dish_id]);
        if(!dish)
            fail('Страву не знайдено');
        const [recipe] = await c.execute('SELECT * FROM recipes WHERE dish_id=? ORDER BY ingredient_id', [dish.id]);
        if(!recipe.length)
            fail('Немає рецептури');
        const [sale] = await c.execute('INSERT INTO sales(dish_id,quantity,price) VALUES(?,?,?)', [dish.id, q, dish.price]);
        for(const r of recipe) {

            let need = Math.round(Number(r.quantity) * q * 1000);

            const [bs] = await c.execute('SELECT * FROM batches WHERE ingredient_id=? AND expiry>=CURRENT_DATE AND quantity>0 ORDER BY expiry,id FOR UPDATE', [r.ingredient_id]);

            for(const b of bs) {

                const used = Math.min(need, Math.round(Number(b.quantity) * 1000));

                if(used) {

                    await c.execute('UPDATE batches SET quantity=quantity-? WHERE id=?', [used / 1000, b.id]);

                    await c.execute('INSERT INTO movements(batch_id,sale_id,quantity,reason,cost) VALUES(?,?,?,?,?)', [b.id, sale.insertId, used / 1000, 'Продаж', b.cost]);

                    need -= used;

                }

            }

            if(need > 0)
                fail('Недостатньо придатних запасів');

        }
    });
    res.json({ ok: true });
}));
app.post('/api/waste', wrap(async (req, res) => {
    const q = positive(req.body.quantity);
    if(!req.body.reason?.trim())
        fail('Вкажіть причину');
    await transaction(async (c) => {
        const [[b]] = await c.execute('SELECT * FROM batches WHERE id=? FOR UPDATE', [req.body.batch_id]);
        if(!b || q > Number(b.quantity))
            fail('Недостатній залишок');
        await c.execute('UPDATE batches SET quantity=quantity-? WHERE id=?', [q, b.id]);
        await c.execute('INSERT INTO movements(batch_id,quantity,reason,cost) VALUES(?,?,?,?)', [b.id, q, req.body.reason, b.cost]);
    });
    res.json({ ok: true });
}));
// Прогноз попиту за 14 завершеними днями.
app.get('/api/plan', wrap(async (req, res) => {
    const days = Number(req.query.days || 7), reserve = Number(req.query.reserve || 0);
    if(!Number.isInteger(days) || days < 1 || days > 30 || !Number.isFinite(reserve) || reserve < 0 || reserve > 100)
        fail('Некоректні параметри');
    const [clock] = await rows('SELECT CURRENT_DATE today');
    const date = n => {
        const d = new Date(clock.today + 'T00:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
    };
    const history = await rows('SELECT dish_id,DATE(created) day,SUM(quantity) qty FROM sales WHERE created>=CURRENT_DATE-INTERVAL 14 DAY AND created<CURRENT_DATE GROUP BY dish_id,DATE(created)');
    const recipes = await rows('SELECT * FROM recipes');
    const ingredients = await rows(lists.ingredients);
    const batches = await rows(lists.batches);
    const result = ingredients.map(i => {
        let daily = 0;
        for(const r of recipes.filter(r => r.ingredient_id === i.id)) {

            const values = Array.from({ length: 14 }, (_, j) => Number(history.find(h => h.dish_id === r.dish_id && h.day === date(j - 14))?.qty || 0));

            daily += forecast(values) * Number(r.quantity);

        }
        return { ...i, daily, ...plan(batches.filter(b => b.ingredient_id === i.id), daily, Array.from({ length: days }, (_, j) => date(j)), Math.max(Number(i.min_stock), daily * days * reserve / 100)) };
    });
    for(const i of result)
        if(i.unit === 'шт')
            i.purchase = Math.ceil(i.purchase);
    res.json({ warning: history.length ? '' : 'Недостатньо історії продажів', items: result });
}));
// Розрізняємо помилки введення, конфлікти та недоступність БД.
app.use((e, req, res, next) => {

    console.error(e.message);

    if(e.status)
        return res.status(e.status).json({ error: e.message });

    if(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENOTFOUND', 'PROTOCOL_CONNECTION_LOST', 'ER_CON_COUNT_ERROR', 'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR'].includes(e.code))
        return res.status(503).json({ error: 'База даних тимчасово недоступна. Повторіть спробу пізніше.' });

    if(e.code === 'ER_ROW_IS_REFERENCED_2')
        return res.status(409).json({ error: 'Запис використовується в інших таблицях' });

    if(e.code === 'ER_DUP_ENTRY')
        return res.status(409).json({ error: 'Такий запис уже існує' });

    if(['ER_NO_REFERENCED_ROW_2', 'ER_BAD_NULL_ERROR', 'ER_DATA_TOO_LONG', 'ER_TRUNCATED_WRONG_VALUE', 'ER_WARN_DATA_OUT_OF_RANGE', 'WARN_DATA_TRUNCATED', 'ER_CHECK_CONSTRAINT_VIOLATED'].includes(e.code))
        return res.status(400).json({ error: 'Перевірте введені дані' });

    res.status(500).json({ error: 'Внутрішня помилка сервера' });

});
app.listen(process.env.PORT || 3001, () => console.log('GastroStock API ready'));
