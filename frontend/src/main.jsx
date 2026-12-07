import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import './style.css';
const base = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
const pages = {
    dashboard: ['Огляд', {}],
    ingredients: ['Інгредієнти', { name: 'Назва', unit: 'Одиниця', min_stock: 'Мінімальний запас' }],
    dishes: ['Меню', { name: 'Назва', price: 'Ціна, грн' }],
    recipes: ['Рецептури', { dish_id: 'Страва', ingredient_id: 'Інгредієнт', quantity: 'Кількість на порцію' }],
    batches: ['Поставки', {
        ingredient_id: 'Інгредієнт',
        quantity: 'Кількість',
        cost: 'Ціна за одиницю',
        expiry: 'Придатний до',
        supplier: 'Постачальник'
    }],
    sales: ['Продажі', { dish_id: 'Страва', quantity: 'Кількість порцій' }],
    waste: ['Списання', { batch_id: 'Партія', quantity: 'Кількість', reason: 'Причина' }],
    plan: ['Закупівлі', {}]
};
const labels = {
    id: 'ID',
    name: 'Назва',
    unit: 'Одиниця',
    stock: 'Залишок',
    min_stock: 'Мін. запас',
    dish: 'Страва',
    ingredient: 'Інгредієнт',
    quantity: 'Кількість / залишок',
    initial_quantity: 'Початкова кількість',
    price: 'Ціна',
    cost: 'Ціна одиниці',
    expiry: 'Придатний до',
    received: 'Надходження',
    supplier: 'Постачальник',
    created: 'Дата',
    reason: 'Причина',
    daily: 'Потреба/день',
    purchase: 'Закупити',
    waste: 'Ризик списання',
    loss: 'Втрати, грн',
    total: 'Сума, грн'
};
const fmt = (v, k) => v == null ? '—' : (['stock', 'min_stock', 'quantity', 'initial_quantity', 'price', 'cost', 'daily', 'purchase', 'waste', 'loss', 'total'].includes(k) ? Number(v).toLocaleString('uk-UA', { maximumFractionDigits: k === 'cost' ? 6 : 3 }) : v);
function Table({ data, onEdit, onDelete }) {
    const [search, S] = useState('');
    const keys = Object.keys(data[0] || {}).filter(k => !['dish_id', 'ingredient_id', 'batch_id', 'sale_id'].includes(k));
    const filtered = data.filter(r => Object.values(r).join(' ').toLowerCase().includes(search.toLowerCase()));
    function csv() {
        const cell = v => '"' + String(v ?? '').replace(/^[=+\-@]/, "'$&").replaceAll('"', '""') + '"';
        const url = URL.createObjectURL(new Blob(['\ufeff' + [keys.map(k => cell(labels[k] || k)).join(';'), ...filtered.map(r => keys.map(k => cell(r[k] != null && ['stock', 'min_stock', 'quantity', 'initial_quantity', 'price', 'cost', 'daily', 'purchase', 'waste', 'loss', 'total'].includes(k) ? Number(Number(r[k]).toFixed(k === 'cost' ? 6 : 3)) : r[k])).join(';'))].join('\n')], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'gastrostock.csv';
        a.click();
        URL.revokeObjectURL(url);
    }
    return <section className="panel">
        <div className="toolbar">
            <input id="record-search" name="search" aria-label="Пошук записів" className="form-control" placeholder="Пошук записів" value={search} onChange={e => S(e.target.value)} />
            <button className="btn btn-outline-success" onClick={csv} disabled={!filtered.length}>CSV ↓</button>
        </div>
        <div className="table-responsive">
            <table className="table align-middle">
                <thead>
                    <tr>
                        {keys.map(k => <th key={k}>
                            {labels[k] || k}
                        </th>)}
                        {onEdit && <th>Дії</th>}
                    </tr>
                </thead>
                <tbody>
                    {filtered.map((r, i) => <tr key={i}>
                        {keys.map(k => <td key={k}>
                            {fmt(r[k], k)}
                        </td>)}
                        {onEdit && <td>
                            <button className="btn btn-sm btn-outline-success me-2" onClick={() => onEdit(r)}>Змінити</button>
                            <button className="btn btn-sm btn-outline-danger" onClick={() => onDelete(r)}>Видалити</button>
                        </td>}
                    </tr>)}
                </tbody>
            </table>
            {!filtered.length && <p className="muted">Немає записів</p>}
        </div>
    </section>;
}
function Dashboard({ d }) {
    if(!d.ingredients)
        return null;
    const low = d.ingredients.filter(i => Number(i.stock) < Number(i.min_stock));
    const exp = d.batches.filter(b => Number(b.quantity) > 0 && b.expiry <= d.soon);
    const max = Math.max(1, ...d.sales.map(s => Number(s.revenue)));
    return <>
        <div className="metrics">
            {[['Виручка за 30 днів', d.sales.reduce((a, s) => a + Number(s.revenue), 0).toFixed(2) + ' грн'], ['Списання за весь час', Number(d.loss).toFixed(2) + ' грн'], ['Низькі запаси', low.length], ['Партії під загрозою', exp.length]].map(([k, v]) => <div className="panel" key={k}>
                <small>
                    {k}
                </small>
                <h2>
                    {v}
                </h2>
            </div>)}
        </div>
        <section className="panel">
            <h2>Динаміка виручки</h2>
            <div className="chart">
                {d.sales.map(s => <div key={s.day} title={s.day + ': ' + s.revenue + ' грн'}>
                    <span style={{ height: Math.max(2, Number(s.revenue) / max * 150) }} />
                    <small>
                        {s.day.slice(8)}
                    </small>
                </div>)}
            </div>
            <small>Останні 30 календарних днів; показано дні з продажами</small>
        </section>
        <section className="panel">
            <h2>Контроль строків</h2>
            {exp.map(b => <p key={b.id}>
                <strong>
                    {b.ingredient}
                </strong>
                ·
                {fmt(b.quantity, 'quantity')}
                ·
                {b.expiry}
                <span className="badge text-bg-warning">
                    {b.expiry < d.today ? 'Прострочено' : 'До 3 днів'}
                </span>
            </p>)}
            {!exp.length && <p>Немає термінових партій</p>}
            {low.map(i => <p key={i.id}>Низький запас:
                {i.name}
            </p>)}
        </section>
    </>;
}
function App() {
    const [token, T] = useState(sessionStorage.getItem('token') || '');
    const [page, P] = useState(() => Object.hasOwn(pages, sessionStorage.getItem('page')) ? sessionStorage.getItem('page') : 'dashboard'), [data, D] = useState([]), [dash, Dash] = useState({}), [refs, Refs] = useState({}), [error, E] = useState(''), [form, F] = useState({}), [edit, Edit] = useState(null), [days, Days] = useState(7), [reserve, R] = useState(15), [warning, W] = useState(''), [busy, B] = useState(false), [loadError, LoadError] = useState(false), [loading, Loading] = useState(true);
    async function api(path, body, method = body ? 'POST' : 'GET') {
        let r;
        try {

            r = await fetch(base + '/' + path, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, ...(body ? { body: JSON.stringify(body) } : {}) });

        }
        catch {

            throw Error('Не вдалося підключитися до сервера. Перевірте з’єднання та повторіть спробу.');

        }
        const j = await r.json().catch(() => ({}));
        if(!r.ok)
            throw Error(j.error || 'Помилка сервера');
        return j;
    }
    async function load() {
        Loading(true);
        LoadError(false);
        try {

            E('');

            W('');

            const j = await api(page === 'plan' ? `plan?days=${days}&reserve=${reserve}` : page);

            if(page === 'dashboard')
                Dash(j);
            else
                D((j.items || j).map(r => page === 'waste' ? { ...r, total: Number(r.quantity) * Number(r.cost) } : page === 'sales' ? { ...r, total: Number(r.quantity) * Number(r.price) } : r));

            W(j.warning || '');

            const [ingredients, dishes, batches] = await Promise.all(['ingredients', 'dishes', 'batches'].map(k => api(k)));

            Refs({ ingredients, dishes, batches });

        }
        catch(e) {

            E(e.message);

            LoadError(true);

        }
        finally {

            Loading(false);

        }
    }
    useEffect(() => {
        if(token)
            load();
    }, [token, page, days, reserve]);
    async function submit(e) {
        e.preventDefault();
        B(true);
        try {

            E('');

            if(!token) {

                const j = await api('login', form);

                sessionStorage.setItem('token', j.token);

                T(j.token);

            }
            else {

                await api(page, edit ? { original: edit, values: form } : form, edit ? 'PATCH' : 'POST');

                await load();

            }

            F({});

            Edit(null);

        }
        catch(e) {

            E(e.message);

        }
        finally {

            B(false);

        }
    }
    const fields = token ? pages[page][1] : { email: 'Email', password: 'Пароль' };
    const editable = ['ingredients', 'dishes', 'recipes'].includes(page);
    const editFields = page === 'ingredients' ? ['name', 'min_stock'] : page === 'dishes' ? ['name', 'price'] : ['quantity'];
    function selectOptions(k) {
        if(k === 'unit')
            return ['г', 'мл', 'шт'].map(v => [v, v]);
        if(k === 'dish_id')
            return (refs.dishes || []).map(r => [r.id, r.name]);
        if(k === 'ingredient_id')
            return (refs.ingredients || []).map(r => [r.id, r.name + ' (' + r.unit + ')']);
        if(k === 'batch_id')
            return (refs.batches || []).filter(r => Number(r.quantity) > 0).map(r => [r.id, `№${r.id} · ${r.ingredient} · ${r.expiry} · ${r.quantity}`]);
        return null;
    }
    return <div className="shell">
        {token && <aside>
            <h3>GastroStock
                <span> 2.1</span>
            </h3>
            <p>Управління запасами</p>
            <nav>
                {Object.entries(pages).map(([k, v]) => <button key={k} className={page === k ? 'active' : ''} onClick={() => {
                    sessionStorage.setItem('page', k);
                    P(k);
                    E('');
                    W('');
                    LoadError(false);
                    Loading(true);
                    F({});
                    Edit(null);
                    D([]);
                }}>
                    {v[0]}
                </button>)}
            </nav>
            <button onClick={() => {
                sessionStorage.removeItem('token');
                sessionStorage.removeItem('page');
                P('dashboard');
                T('');
                F({});
                E('');
                W('');
                D([]);
                Dash({});
                Refs({});
                Edit(null);
            }}>Вийти</button>
        </aside>}
        <main>
            <header>
                <small>GASTROSTOCK /
                    {token ? pages[page][0] : 'Авторизація'}
                </small>
                <h1>
                    {token ? pages[page][0] : 'Вхід до GastroStock'}
                </h1>
            </header>
            {error && <div className="alert alert-danger">
                {error}
            </div>}
            {warning && page === 'plan' && <div className="alert alert-warning">
                {warning}
            </div>}
            {Object.keys(fields).length > 0 && <form className="panel" onSubmit={submit}>
                <h2>
                    {edit ? 'Редагування' : token ? 'Новий запис' : 'Введіть облікові дані'}
                </h2>
                <div className="fields">
    {Object.entries(fields)
        .filter(([k]) => !edit || editFields.includes(k))
        .map(([k, v]) => {
            const opts = selectOptions(k);

            return (
                <label key={k} htmlFor={"field-" + k}>
                    {v}

                    {opts ? (
                        <select
                            id={"field-" + k}
                            name={k}
                            required
                            className="form-select"
                            value={form[k] ?? ''}
                            onChange={e =>
                                F({ ...form, [k]: e.target.value })
                            }
                        >
                            <option value="">Оберіть…</option>

                            {opts.map(([id, name]) => (
                                <option key={id} value={id}>
                                    {name}
                                </option>
                            ))}
                        </select>
                    ) : (
                        <input
                            id={"field-" + k}
                            name={k}
                            autoComplete="off"
                            required
                            className="form-control"
                            type={
                                k === 'password' ? 'password' :
                                k === 'expiry' ? 'date' :
                                k === 'email' ? 'email' :
                                ['quantity', 'cost', 'price', 'min_stock']
                                    .includes(k) ? 'number' : 'text'
                            }
                            min={
                                ['quantity', 'cost', 'price', 'min_stock']
                                    .includes(k) ? 0 : undefined
                            }
                            step={
                                k === 'quantity' && page === 'sales'
                                    ? 1 : 'any'
                            }
                            value={form[k] ?? ''}
                            onChange={e =>
                                F({ ...form, [k]: e.target.value })
                            }
                        />
                    )}
                </label>
            );
        })}
</div>
                <button disabled={busy} className="btn btn-success mt-3">
                    {edit ? 'Зберегти' : token ? 'Додати' : 'Увійти'}
                </button>
                {edit && <button type="button" className="btn btn-light mt-3 ms-2" onClick={() => {
                    Edit(null);
                    F({});
                }}>Скасувати</button>}
            </form>}
            {token && page === 'plan' && <div className="panel fields">
                <label htmlFor="plan-days">Днів прогнозу
                    <input id="plan-days" name="days" className="form-control" type="number" min="1" max="30" value={days} onChange={e => Days(e.target.value)} />
                </label>
                <label htmlFor="plan-reserve">Страховий запас, %
                    <input id="plan-reserve" name="reserve" className="form-control" type="number" min="0" max="100" value={reserve} onChange={e => R(e.target.value)} />
                </label>
            </div>}
            {token && (loading ? <p role="status">Завантаження…</p> : loadError ? <button className="btn btn-outline-success" onClick={load}>Повторити спробу</button> : page === 'dashboard' ? <Dashboard d={dash} /> : <Table key={page} data={data} onEdit={editable ? r => {
                Edit(r);
                F(r);
                window.scrollTo(0, 0);
            } : null} onDelete={async (r) => {
                if(!confirm('Видалити запис?'))
                    return;
                try {

                    await api(page, r, 'DELETE');

                    await load();

                }
                catch(e) {

                    E(e.message);

                }
            }} />)}
        </main>
    </div>;
}
;
createRoot(document.getElementById('root')).render(<App />);
