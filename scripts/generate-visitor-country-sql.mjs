import { mkdir, open, rename, unlink } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import mysql from 'mysql2/promise';
import { ipGeolocationDatabaseInfo } from '../lib/ip-geolocation.ts';
import { generateVisitorCountrySql, visitorCountryIpQuery } from '../lib/site-country-backfill.ts';

if (process.argv.includes('--help')) {
  console.log('只读扫描历史访客IP并生成回填SQL，不执行更新。\nnode --env-file=.env.mysql --import tsx scripts/generate-visitor-country-sql.mjs [--output private-generated/visitor-country-backfill.sql]');
} else {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--output' || !args[1])) throw Error('参数不正确，请使用 --help');
  ipGeolocationDatabaseInfo();
  for (const key of ['MYSQL_HOST','MYSQL_USER','MYSQL_PASSWORD','MYSQL_DATABASE']) if (!process.env[key]) throw Error(`缺少配置：${key}`);
  const destination = resolve(args[1] || 'private-generated/visitor-country-backfill.sql');
  if (!destination.endsWith('.sql')) throw Error('输出文件必须使用.sql后缀');
  const temporary = destination + '.' + process.pid + '.tmp';
  let connection, output, createdTemporary = false;
  try {
    await mkdir(dirname(destination), { recursive:true });
    output = await open(temporary, 'wx', 0o600);
    createdTemporary = true;
    connection = await mysql.createConnection({ host:process.env.MYSQL_HOST, user:process.env.MYSQL_USER, password:process.env.MYSQL_PASSWORD, database:process.env.MYSQL_DATABASE, port:Number(process.env.MYSQL_PORT || 3306), connectTimeout:10000, charset:'utf8mb4_general_ci' });
    const result = await generateVisitorCountrySql(async (after, cutoff) => {
      const [rows] = await connection.execute({ sql:visitorCountryIpQuery, timeout:30000 }, [after, cutoff]);
      return rows;
    }, async sql => { await output.writeFile(sql, 'utf8'); });
    await output.close(); output = undefined;
    await rename(temporary, destination);
    console.log(JSON.stringify({ ...result, output:destination, databaseUpdated:false }, null, 2));
  } catch (error) {
    await output?.close();
    if (createdTemporary) await unlink(temporary);
    console.error('回填SQL生成失败：' + (typeof error?.code === 'string' ? error.code : '请检查访客表、本地IP库及输出文件。') + '；未更新业务数据库。');
    process.exitCode = 1;
  } finally { await connection?.end(); }
}
