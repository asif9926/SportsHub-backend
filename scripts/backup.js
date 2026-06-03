// File: scripts/backup.js
require('dotenv').config();
const { exec } = require('child_process');
const cron = require('node-cron');

// 🔥 Phase 11: Automated Database Backup (Daily at 12:00 AM)
cron.schedule('0 0 * * *', () => {
    console.log('⏳ Starting daily database backup...');
    
    const dbUri = process.env.MONGODB_URI;
    const backupCommand = `mongodump --uri="${dbUri}" --out="./backups/backup-${Date.now()}"`;

    exec(backupCommand, (error, stdout, stderr) => {
        if (error) {
            console.error(`❌ Backup Failed: ${error.message}`);
            return;
        }
        console.log(`✅ Backup Successful! Data saved to /backups folder.`);
        // [Optional]: You can add code here to push this folder to a Private GitHub Repo
    });
});

console.log('🛡️ Backup cron job initialized.');