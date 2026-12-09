import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

const password = process.env.DEMO_PASSWORD;

if(!password || password.length < 8)
    throw Error('Set DEMO_PASSWORD in .env');

const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true'
        ? { rejectUnauthorized: true }
        : undefined
});

try {
    await db.execute(
        'INSERT IGNORE INTO users(email,password,role) VALUES(?,?,?)',
        [
            'admin@example.com',
            await bcrypt.hash(password, 12),
            'ADMIN'
        ]
    );

    console.log('Administrator seed completed');
} finally {
    await db.end();
}