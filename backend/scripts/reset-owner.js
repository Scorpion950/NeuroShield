require('dotenv').config({path: require('path').join(__dirname, '../.env')});
const bcrypt = require('bcryptjs');
const { getPool, initializeDatabase, execute } = require('../src/config/database');
const config = require('../src/config/config');
(async()=>{
 const password=process.env.ADMIN_PASSWORD;
 if(!password||password.length<12||Buffer.byteLength(password)>72) throw new Error('Set ADMIN_PASSWORD (12–72 bytes) in backend/.env first.');
 await initializeDatabase();
 const result=await execute("UPDATE users SET password=$1, role='super_admin', is_active=1 WHERE username=$2",[bcrypt.hashSync(password,12),config.OWNER_USERNAME]);
 if(result.rowCount!==1)throw new Error('Owner account not found.');
 console.log('Owner password reset. Previous login tokens are invalid.');
})().catch(err=>{console.error(err.message);process.exitCode=1;}).finally(()=>getPool().end());
