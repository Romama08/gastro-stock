import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
dotenv.config();
const db = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});
const password = process.env.DEMO_PASSWORD;
if(!password || password.length < 8)
    throw Error('Set DEMO_PASSWORD in .env');
await db.execute('INSERT IGNORE INTO users(email,password,role) VALUES(?,?,?)', ['admin@example.com', await bcrypt.hash(password, 12), 'ADMIN']);
await db.end();
