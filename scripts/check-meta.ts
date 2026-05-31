import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(__dirname, '../assets/arbolec.db');
const db = new Database(DB_PATH);

const rows = db.prepare('SELECT * FROM tb_meta_caracteristica').all();
console.table(rows);
