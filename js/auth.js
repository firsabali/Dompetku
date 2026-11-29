// Konfigurasi EmailJS (isi 3 kode dari dasbor EmailJS Anda agar kode OTP terkirim ke email pendaftar)
const EMAILJS_CONFIG = {
    publicKey: 'mUZbKe7BfVOs2UnLR',
    serviceId: 'service_5cs9ued',
    templateId: 'template_hc3iyow'
};

window.togglePassword = function (inputId, btn) {
    const input = document.getElementById(inputId);
    if (!input) return;
    if (input.type === 'password') {
        input.type = 'text';
        btn.innerText = '🙈';
    } else {
        input.type = 'password';
        btn.innerText = '👁️';
    }
};

function generateSalt() {
    if (window.crypto && window.crypto.getRandomValues) {
        const arr = new Uint8Array(16);
        window.crypto.getRandomValues(arr);
        return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return Math.random().toString(36).substring(2) + Date.now().toString(36);
}

function generateSecureOtp() {
    if (window.crypto && window.crypto.getRandomValues) {
        const arr = new Uint32Array(1);
        window.crypto.getRandomValues(arr);
        return String(100000 + (arr[0] % 900000));
    }
    return String(Math.floor(100000 + Math.random() * 900000));
}

function sha256Fallback(str) {
    const bytes = new TextEncoder().encode(str);
    const K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const bitLen = bytes.length * 8;
    const totalLen = (((bytes.length + 8) >> 6) + 1) * 64;
    const buf = new Uint8Array(totalLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(totalLen - 4, bitLen >>> 0, false);

    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    const W = new Uint32Array(64);

    for (let offset = 0; offset < totalLen; offset += 64) {
        for (let i = 0; i < 16; i++) W[i] = view.getUint32(offset + i * 4, false);
        for (let i = 16; i < 64; i++) {
            const s0 = rotr(7, W[i - 15]) ^ rotr(18, W[i - 15]) ^ (W[i - 15] >>> 3);
            const s1 = rotr(17, W[i - 2]) ^ rotr(19, W[i - 2]) ^ (W[i - 2] >>> 10);
            W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
        }
        let [a, b, c, d, e, f, g, h] = H;
        for (let i = 0; i < 64; i++) {
            const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
            const ch = (e & f) ^ (~e & g);
            const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
            const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
            const maj = (a & b) ^ (a & c) ^ (b & c);
            const temp2 = (S0 + maj) >>> 0;
            h = g; g = f; f = e; e = (d + temp1) >>> 0;
            d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
        }
        H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
        H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
        H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
        H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(v => v.toString(16).padStart(8, '0')).join('');
}

async function hashPassword(password, salt = '') {
    const payload = `${salt}:${password}`;
    if (window.crypto && window.crypto.subtle) {
        const encoder = new TextEncoder();
        const data = encoder.encode(payload);
        const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return sha256Fallback(payload);
}

function isEmailJsConfigured() {
    return (
        EMAILJS_CONFIG.publicKey &&
        !EMAILJS_CONFIG.publicKey.startsWith('ISI_') &&
        EMAILJS_CONFIG.serviceId &&
        !EMAILJS_CONFIG.serviceId.startsWith('ISI_') &&
        EMAILJS_CONFIG.templateId &&
        !EMAILJS_CONFIG.templateId.startsWith('ISI_')
    );
}

async function sendVerificationOtpEmail(toEmail, toName, otpCode) {
    if (!window.emailjs) {
        throw new Error('Layanan pengirim email belum termuat. Periksa koneksi internet Anda.');
    }
    if (!isEmailJsConfigured()) {
        throw new Error('Konfigurasi EmailJS belum diisi pada js/auth.js. Lengkapi publicKey, serviceId, dan templateId terlebih dahulu.');
    }

    window.emailjs.init({ publicKey: EMAILJS_CONFIG.publicKey });
    return window.emailjs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateId, {
        to_email: toEmail,
        to_name: toName,
        otp_code: otpCode,
        app_name: 'DompetKu'
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const otpVerifyForm = document.getElementById('otpVerifyForm');

    if (registerForm && otpVerifyForm) {
        const formOpenedAt = Date.now();
        let pendingReg = null;
        let expiryInterval = null;
        let resendInterval = null;

        const step1El = document.getElementById('registerStep1');
        const step2El = document.getElementById('registerStep2');
        const btnSendOtp = document.getElementById('btnSendOtp');
        const btnVerifyOtp = document.getElementById('btnVerifyOtp');
        const btnResendOtp = document.getElementById('btnResendOtp');
        const btnBackToForm = document.getElementById('btnBackToForm');
        const otpInput = document.getElementById('otpInput');
        const otpExpiryTimer = document.getElementById('otpExpiryTimer');

        function clearTimers() {
            clearInterval(expiryInterval);
            clearInterval(resendInterval);
        }

        function startOtpTimers() {
            clearTimers();

            // Timer masa berlaku OTP 5 menit
            expiryInterval = setInterval(() => {
                if (!pendingReg) return;
                const remainingMs = pendingReg.expiresAt - Date.now();
                if (remainingMs <= 0) {
                    clearInterval(expiryInterval);
                    otpExpiryTimer.innerText = 'Kedaluwarsa';
                    otpExpiryTimer.style.color = 'var(--danger)';
                    return;
                }
                const totalSec = Math.ceil(remainingMs / 1000);
                const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
                const secs = String(totalSec % 60).padStart(2, '0');
                otpExpiryTimer.innerText = `${mins}:${secs}`;
                otpExpiryTimer.style.color = totalSec <= 60 ? 'var(--danger)' : 'var(--primary-blue)';
            }, 1000);

            // Timer jeda kirim ulang 60 detik (anti-spam)
            let cooldownSec = 60;
            btnResendOtp.disabled = true;
            btnResendOtp.innerText = `Kirim Ulang (${cooldownSec}d)`;

            resendInterval = setInterval(() => {
                cooldownSec -= 1;
                if (cooldownSec <= 0) {
                    clearInterval(resendInterval);
                    btnResendOtp.disabled = false;
                    btnResendOtp.innerText = 'Kirim Ulang Kode';
                } else {
                    btnResendOtp.innerText = `Kirim Ulang (${cooldownSec}d)`;
                }
            }, 1000);
        }

        async function issueAndSendOtp(name, email, password) {
            const otpCode = generateSecureOtp();
            const otpSalt = generateSalt();
            const otpHash = await hashPassword(otpCode, otpSalt);

            await sendVerificationOtpEmail(email, name, otpCode);

            pendingReg = {
                name: name,
                email: email,
                password: password,
                otpSalt: otpSalt,
                otpHash: otpHash,
                expiresAt: Date.now() + 5 * 60 * 1000,
                attempts: 0
            };

            document.getElementById('otpTargetEmail').innerText = email;
            otpInput.value = '';
            otpExpiryTimer.innerText = '05:00';
            otpExpiryTimer.style.color = 'var(--primary-blue)';

            step1El.style.display = 'none';
            step2El.style.display = 'block';
            startOtpTimers();
            setTimeout(() => otpInput.focus(), 100);
        }

        otpInput.addEventListener('input', () => {
            otpInput.value = otpInput.value.replace(/[^0-9]/g, '').slice(0, 6);
        });

        registerForm.addEventListener('submit', async function (e) {
            e.preventDefault();

            // 1. Cek Honeypot anti-bot
            const honeypot = document.getElementById('websiteUrl');
            if (honeypot && honeypot.value.trim() !== '') {
                return;
            }

            // 2. Cek kecepatan pengisian manusiawi (minimal 2 detik)
            if (Date.now() - formOpenedAt < 2000) {
                AppModal.show({
                    title: 'Terlalu Cepat',
                    message: 'Silakan periksa kembali data pendaftaran Anda sebelum mengirim.',
                    type: 'alert',
                    icon: '🛡️'
                });
                return;
            }

            const name = document.getElementById('name').value.trim();
            const email = document.getElementById('email').value.trim().toLowerCase();
            const password = document.getElementById('password').value;

            const users = Storage.getUsers();
            if (users.find(u => u.email.toLowerCase() === email)) {
                AppModal.show({
                    title: 'Email Terdaftar',
                    message: 'Email ini sudah digunakan. Silakan masuk.',
                    type: 'alert',
                    icon: '❌'
                });
                return;
            }

            btnSendOtp.disabled = true;
            btnSendOtp.innerText = 'Mengirim Kode...';

            try {
                await issueAndSendOtp(name, email, password);
                if (typeof AppToast === 'function') {
                    AppToast('Kode verifikasi dikirim ke email Anda');
                }
            } catch (err) {
                AppModal.show({
                    title: 'Gagal Mengirim Kode',
                    message: err && err.message ? err.message : 'Pastikan email valid dan koneksi internet aktif.',
                    type: 'alert',
                    icon: '⚠️'
                });
            } finally {
                btnSendOtp.disabled = false;
                btnSendOtp.innerText = 'Kirim Kode Verifikasi';
            }
        });

        btnResendOtp.addEventListener('click', async () => {
            if (!pendingReg || btnResendOtp.disabled) return;
            btnResendOtp.disabled = true;
            btnResendOtp.innerText = 'Mengirim...';

            try {
                await issueAndSendOtp(pendingReg.name, pendingReg.email, pendingReg.password);
                if (typeof AppToast === 'function') {
                    AppToast('Kode baru telah dikirim ke email');
                }
            } catch (err) {
                btnResendOtp.disabled = false;
                btnResendOtp.innerText = 'Kirim Ulang Kode';
                AppModal.show({
                    title: 'Gagal Kirim Ulang',
                    message: err && err.message ? err.message : 'Gagal mengirim ulang kode verifikasi.',
                    type: 'alert',
                    icon: '⚠️'
                });
            }
        });

        btnBackToForm.addEventListener('click', () => {
            clearTimers();
            pendingReg = null;
            step2El.style.display = 'none';
            step1El.style.display = 'block';
        });

        otpVerifyForm.addEventListener('submit', async function (e) {
            e.preventDefault();
            if (!pendingReg) return;

            if (Date.now() > pendingReg.expiresAt) {
                AppModal.show({
                    title: 'Kode Kedaluwarsa',
                    message: 'Masa berlaku kode 5 menit telah habis. Silakan tekan Kirim Ulang Kode.',
                    type: 'alert',
                    icon: '⌛'
                });
                return;
            }

            if (pendingReg.attempts >= 5) {
                AppModal.show({
                    title: 'Batas Percobaan Habis',
                    message: 'Terlalu banyak salah memasukkan kode. Silakan kirim ulang kode baru.',
                    type: 'alert',
                    icon: '🔒'
                });
                return;
            }

            const enteredCode = otpInput.value.trim();
            if (enteredCode.length !== 6) {
                AppModal.show({
                    title: 'Kode Tidak Lengkap',
                    message: 'Masukkan 6 digit angka kode verifikasi dari email Anda.',
                    type: 'alert',
                    icon: '⚠️'
                });
                return;
            }

            btnVerifyOtp.disabled = true;
            btnVerifyOtp.innerText = 'Memverifikasi...';

            try {
                const enteredHash = await hashPassword(enteredCode, pendingReg.otpSalt);
                if (enteredHash !== pendingReg.otpHash) {
                    pendingReg.attempts += 1;
                    const sisa = 5 - pendingReg.attempts;
                    AppModal.show({
                        title: 'Kode Salah',
                        message: sisa > 0
                            ? `Kode verifikasi tidak cocok. Sisa kesempatan: ${sisa} kali.`
                            : 'Kesempatan habis. Silakan tekan Kirim Ulang Kode.',
                        type: 'alert',
                        icon: '❌'
                    });
                    return;
                }

                // Kode valid -> buat akun permanen dengan hash SHA-256
                const users = Storage.getUsers();
                if (users.find(u => u.email.toLowerCase() === pendingReg.email)) {
                    AppModal.show({
                        title: 'Email Terdaftar',
                        message: 'Email ini sudah terdaftar. Silakan masuk.',
                        type: 'alert',
                        icon: 'ℹ️'
                    });
                    return;
                }

                const salt = generateSalt();
                const passwordHash = await hashPassword(pendingReg.password, salt);

                const newUser = {
                    name: pendingReg.name,
                    email: pendingReg.email,
                    emailVerified: true,
                    salt: salt,
                    passwordHash: passwordHash,
                    data: {
                        transactions: [],
                        wishlists: [],
                        habits: [],
                        activities: [],
                        needs: []
                    }
                };

                users.push(newUser);
                Storage.saveUsers(users);
                clearTimers();
                pendingReg = null;

                const targetLogin = typeof getLoginUrl === 'function' ? getLoginUrl() : './';
                AppModal.show({
                    title: 'Verifikasi Berhasil',
                    message: 'Email terverifikasi dan akun Anda berhasil dibuat. Silakan masuk sekarang.',
                    type: 'alert',
                    icon: '✅',
                    onConfirm: () => {
                        window.location.href = targetLogin;
                    }
                });
            } finally {
                btnVerifyOtp.disabled = false;
                btnVerifyOtp.innerText = 'Verifikasi & Buat Akun';
            }
        });
    }

    if (loginForm) {
        loginForm.addEventListener('submit', async function (e) {
            e.preventDefault();
            const email = document.getElementById('email').value.trim().toLowerCase();
            const password = document.getElementById('password').value;
            const users = Storage.getUsers();
            const userIndex = users.findIndex(u => u.email.toLowerCase() === email);

            if (userIndex === -1) {
                AppModal.show({
                    title: 'Gagal Masuk',
                    message: 'Email atau password tidak sesuai.',
                    type: 'alert',
                    icon: '🔒'
                });
                return;
            }

            const user = users[userIndex];
            let isValid = false;

            if (user.passwordHash) {
                const inputHash = await hashPassword(password, user.salt || '');
                isValid = inputHash === user.passwordHash;
            } else if (user.password) {
                isValid = user.password === password;
                if (isValid) {
                    const newSalt = generateSalt();
                    users[userIndex].salt = newSalt;
                    users[userIndex].passwordHash = await hashPassword(password, newSalt);
                    delete users[userIndex].password;
                    Storage.saveUsers(users);
                }
            }

            if (isValid) {
                Storage.login(user.email);
                window.location.href = 'dashboard.html';
            } else {
                AppModal.show({
                    title: 'Gagal Masuk',
                    message: 'Email atau password tidak sesuai.',
                    type: 'alert',
                    icon: '🔒'
                });
            }
        });
    }
});