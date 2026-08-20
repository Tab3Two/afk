import http from 'http';
import fs from 'fs';
import { fork } from 'child_process';
import process from 'process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);

if (!process.env.IS_CHILD) {
    // ==========================================
    // 1. TIẾN TRÌNH CHA (MASTER LAUNCHER)
    // ==========================================
    const PORT = process.env.PORT || 3000;
    http.createServer((req, res) => {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('🤖 Master Launcher đang quản lý vòng đời Bot an toàn!');
    }).listen(PORT, () => {
        console.log(`==================================================`);
        console.log(`🌐 Web Server Master đã mở thành công tại Cổng: ${PORT}`);
        console.log(`==================================================\n`);
        spawnBotWorker(3000);
    });

    function spawnBotWorker(delayTime) {
        setTimeout(() => {
            console.log(`🚀 [MASTER] Đang tạo một tiến trình Bot Worker mới tinh...`);
            const child = fork(__filename, [], {
                env: { ...process.env, IS_CHILD: 'true' },
                execArgv: ['--max-old-space-size=128']
            });

            let nextDelay = 30000;

            child.on('message', (msg) => {
                if (msg && msg.type === 'SET_RECONNECT_DELAY') {
                    nextDelay = msg.value;
                }
            });

            child.on('exit', (code) => {
                console.log(`[MASTER] Tiến trình Bot Worker đã đóng. Gột rửa sạch 100% RAM rác.`);
                console.log(`🔄 [MASTER] Sẽ tự động hồi sinh Bot mới sau ${nextDelay / 1000} giây...`);
                spawnBotWorker(nextDelay);
            });
        }, delayTime);
    }

} else {
    // ==========================================
    // 2. TIẾN TRÌNH CON (BOT WORKER CHẠY GAME)
    // ==========================================
    const runBotWorker = async () => {
        const mineflayer = (await import('mineflayer')).default;
       
        let CONFIG;
        try {
            CONFIG = JSON.parse(fs.readFileSync('./config.json', 'utf8'));
        } catch (e) {
            console.error("❌ [CHILD LỖI] Không đọc được file config.json!");
            process.exit(1);
        }

        const bot = mineflayer.createBot({
            host: CONFIG.client.host,
            port: parseInt(CONFIG.client.port),
            username: CONFIG.client.username,
            version: CONFIG.client.version,
            plugins: [],
            checkTimeoutInterval: 60000,
            physicsEnabled: false
        });

        let antiAfkTimer;

        bot.once('error', (error) => {
            console.error(`[ERROR] Sự cố kết nối mạng: ${error?.message ?? error}`);
            process.send({ type: 'SET_RECONNECT_DELAY', value: 30000 });
            clearTimeout(antiAfkTimer);
            process.exit(0);
        });

        bot.once('kicked', (rawResponse) => {
            let kickMessage = rawResponse;
            if (typeof rawResponse === 'object' && rawResponse !== null) {
                try {
                    kickMessage = rawResponse.toMotd ? rawResponse.toMotd() : (rawResponse.text || JSON.stringify(rawResponse));
                } catch (e) {
                    kickMessage = JSON.stringify(rawResponse);
                }
            }
            console.error(`[KICKED] Bot bị kick khỏi server: ${kickMessage}`);

            // 🔥 ĐÃ SỬA THÀNH ĐÚNG 2 PHÚT (120000ms) THEO Ý CẬU:
            if (kickMessage.includes('duplicate_login') || kickMessage.includes('already online') || kickMessage.includes('trùng lặp')) {
                console.log(`⚠️ [CẢNH BÁO] Xác ma vẫn kẹt! Sẽ lùi lại 2 phút (120s) để vừa xóa xác vừa né bộ đếm tự tắt...`);
                process.send({ type: 'SET_RECONNECT_DELAY', value: 120000 });
            } else {
                process.send({ type: 'SET_RECONNECT_DELAY', value: 30000 });
            }

            clearTimeout(antiAfkTimer);
            process.exit(0);
        });

        bot.once('end', (reason) => {
            console.log(`[END] Kết nối kết thúc. Lý do: ${reason ?? 'Không rõ'}`);
            process.send({ type: 'SET_RECONNECT_DELAY', value: 30000 });
            clearTimeout(antiAfkTimer);
            process.exit(0);
        });

        bot.once('spawn', () => {
            console.log(`\n🌟 [SUCCESS] Bot '${bot.username}' đã xuất hiện an toàn trong map!`);
           
            const antiAfkLoop = () => {
                if (!bot || !bot._client) return;
                try {
                    bot._client.write('arm_animation', { hand: 0 });
                    console.log(`[${new Date().toLocaleTimeString()}] [AFK] Đã gửi gói tin giữ mạng.`);
                } catch (err) {}
                antiAfkTimer = setTimeout(antiAfkLoop, 45000);
            };

            console.log(`⏳ [INFO] Hoãn 10 giây chờ thế giới của server ổn định...`);
            antiAfkTimer = setTimeout(antiAfkLoop, 10000);
        });
    };

    runBotWorker().catch((err) => {
        console.error("[CRITICAL CHILD LỖI]:", err);
        process.exit(1);
    });
} 