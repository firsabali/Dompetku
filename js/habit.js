(function () {
    let selectedHabitId = null;
    let viewYear = new Date().getFullYear();
    let viewMonth = new Date().getMonth();
    let pendingFailTarget = null;

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function getTodayStr() {
        if (typeof getLocalTodayStr === 'function') return getLocalTodayStr();
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }

    function parseYMD(dateStr) {
        const [y, m, d] = String(dateStr).split('-').map(Number);
        return new Date(y, m - 1, d);
    }

    function formatYMD(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function formatIndoDate(dateStr) {
        if (!dateStr) return '-';
        const parts = String(dateStr).split('-');
        if (parts.length !== 3) return dateStr;
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        const mIdx = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        if (mIdx >= 0 && mIdx < 12 && !isNaN(day)) {
            return `${day} ${months[mIdx]} ${parts[0]}`;
        }
        return dateStr;
    }

    // Bersihkan catatan gagal otomatis lama (auto: true) agar kembali menjadi status "Tidak Cek-in"
    function cleanLegacyAutoFailed() {
        const data = Storage.getUserData();
        const habits = Array.isArray(data.habits) ? data.habits : [];
        let changed = false;

        habits.forEach(habit => {
            if (!habit.records || typeof habit.records !== 'object') {
                habit.records = {};
                return;
            }
            Object.keys(habit.records).forEach(dStr => {
                if (habit.records[dStr] && habit.records[dStr].auto === true) {
                    delete habit.records[dStr];
                    changed = true;
                }
            });
        });

        if (changed) {
            data.habits = habits;
            Storage.saveUserData(data);
        }
    }

    // Evaluasi status tanggal:
    // 'success' = hijau, 'failed' = merah (dengan alasan), 'missed' = Tidak Cek-in (tanggal lewat belum diisi), 'pending' = hari ini belum cek-in
    function getEffectiveDayStatus(habit, dateStr, todayStr) {
        if (!habit.startDate || dateStr < habit.startDate) return 'before';
        if (dateStr > todayStr) return 'future';

        const rec = habit.records && habit.records[dateStr];
        if (rec && rec.status === 'success') return 'success';
        if (rec && rec.status === 'failed') return 'failed';

        if (dateStr < todayStr) return 'missed';
        return 'pending';
    }

    function calculateHabitStats(habit, todayStr) {
        let success = 0;
        let failed = 0;
        let missed = 0;

        if (habit.startDate && habit.startDate <= todayStr) {
            const cursor = parseYMD(habit.startDate);
            const end = parseYMD(todayStr);

            while (cursor <= end) {
                const dStr = formatYMD(cursor);
                const st = getEffectiveDayStatus(habit, dStr, todayStr);
                if (st === 'success') success++;
                else if (st === 'failed') failed++;
                else if (st === 'missed') missed++;
                cursor.setDate(cursor.getDate() + 1);
            }
        }

        const totalEvaluated = success + failed + missed;
        const pct = totalEvaluated > 0 ? Math.round((success / totalEvaluated) * 100) : 0;

        let streak = 0;
        if (habit.startDate && habit.startDate <= todayStr) {
            const cursor = parseYMD(todayStr);
            const start = parseYMD(habit.startDate);

            if (getEffectiveDayStatus(habit, todayStr, todayStr) === 'pending') {
                cursor.setDate(cursor.getDate() - 1);
            }

            while (cursor >= start) {
                const dStr = formatYMD(cursor);
                if (getEffectiveDayStatus(habit, dStr, todayStr) === 'success') {
                    streak++;
                    cursor.setDate(cursor.getDate() - 1);
                } else {
                    break;
                }
            }
        }

        return { success, failed, missed, pct, streak };
    }

    window.switchTabHabit = function (tabName) {
        const isBuat = tabName === 'buat';
        document.getElementById('tabTracker').classList.toggle('active', !isBuat);
        document.getElementById('tabBuat').classList.toggle('active', isBuat);
        document.getElementById('btnTabTracker').classList.toggle('active', !isBuat);
        document.getElementById('btnTabBuat').classList.toggle('active', isBuat);

        if (isBuat) {
            if (!document.getElementById('habitId').value) {
                document.getElementById('habitStartDate').value = getTodayStr();
            }
        } else {
            renderHabitPage();
        }
    };

    window.selectHabit = function (id) {
        selectedHabitId = String(id);
        renderHabitPage();
    };

    window.changeHabitMonth = function (delta) {
        viewMonth += delta;
        if (viewMonth < 0) {
            viewMonth = 11;
            viewYear -= 1;
        } else if (viewMonth > 11) {
            viewMonth = 0;
            viewYear += 1;
        }
        renderHabitPage();
    };

    function saveHabitRecord(habitId, dateStr, newStatus, reasonText) {
        const todayStr = getTodayStr();
        const data = Storage.getUserData();
        const idx = (data.habits || []).findIndex(h => String(h.id) === String(habitId));
        if (idx === -1) return;

        const habit = data.habits[idx];
        const currentStatus = getEffectiveDayStatus(habit, dateStr, todayStr);

        if (currentStatus === 'success' || currentStatus === 'failed') {
            if (typeof AppToast === 'function') {
                AppToast('Status tanggal ini sudah permanen');
            }
            return;
        }

        if (currentStatus !== 'pending' && currentStatus !== 'missed') return;

        if (!habit.records || typeof habit.records !== 'object') {
            habit.records = {};
        }

        if (newStatus === 'failed') {
            habit.records[dateStr] = {
                status: 'failed',
                reason: String(reasonText || '').trim()
            };
        } else {
            habit.records[dateStr] = {
                status: 'success'
            };
        }

        Storage.saveUserData(data);
        renderHabitPage();

        if (typeof AppToast === 'function') {
            AppToast(newStatus === 'success'
                ? `Berhasil tercatat (${formatIndoDate(dateStr)})`
                : `Gagal & alasan tercatat (${formatIndoDate(dateStr)})`
            );
        }
    }

    window.setHabitDayStatus = function (habitId, dateStr, newStatus) {
        const todayStr = getTodayStr();
        const data = Storage.getUserData();
        const habit = (data.habits || []).find(h => String(h.id) === String(habitId));
        if (!habit) return;

        const currentStatus = getEffectiveDayStatus(habit, dateStr, todayStr);
        if (currentStatus === 'success' || currentStatus === 'failed') {
            if (typeof AppToast === 'function') {
                AppToast('Status sudah permanen dan tidak dapat diubah');
            }
            return;
        }

        if (currentStatus !== 'pending' && currentStatus !== 'missed') return;

        if (newStatus === 'failed') {
            openFailReasonModal(habitId, dateStr);
            return;
        }

        saveHabitRecord(habitId, dateStr, 'success', '');
    };

    window.setTodayHabitStatus = function (status) {
        if (!selectedHabitId) return;
        setHabitDayStatus(selectedHabitId, getTodayStr(), status);
    };

    window.closeHabitActionModal = function () {
        const overlay = document.getElementById('habitActionOverlay');
        if (overlay) overlay.classList.remove('show');
        pendingFailTarget = null;
    };

    window.pickQuickReason = function (text) {
        const input = document.getElementById('habitFailReasonInput');
        if (!input) return;
        input.value = text;
        input.focus();
    };

    function openFailReasonModal(habitId, dateStr) {
        const data = Storage.getUserData();
        const habit = (data.habits || []).find(h => String(h.id) === String(habitId));
        if (!habit) return;

        pendingFailTarget = { habitId: String(habitId), dateStr };

        const badge = document.getElementById('habitModalBadge');
        badge.className = 'habit-status-pill failed';
        badge.innerText = '❌ Catat Gagal';

        document.getElementById('habitModalTitle').innerText = `${habit.icon || '🏃'} ${habit.name}`;
        document.getElementById('habitModalSub').innerText = `Tanggal: ${formatIndoDate(dateStr)}`;

        document.getElementById('habitModalCheckinSection').style.display = 'none';
        document.getElementById('habitModalDetailSection').style.display = 'none';
        document.getElementById('habitModalReasonSection').style.display = 'block';

        const input = document.getElementById('habitFailReasonInput');
        input.value = '';

        const overlay = document.getElementById('habitActionOverlay');
        overlay.classList.add('show');
        setTimeout(() => input.focus(), 60);
    }

    function openMissedCheckinModal(habit, dateStr, isToday) {
        const badge = document.getElementById('habitModalBadge');
        badge.className = isToday ? 'habit-status-pill pending' : 'habit-status-pill missed';
        badge.innerText = isToday ? '⏳ Belum Cek-in' : '⚠️ Tidak Cek-in';

        document.getElementById('habitModalTitle').innerText = `${habit.icon || '🏃'} ${habit.name}`;
        document.getElementById('habitModalSub').innerText = isToday
            ? `Cek-in hari ini (${formatIndoDate(dateStr)})`
            : `Isi cek-in susulan untuk tanggal ${formatIndoDate(dateStr)}`;

        document.getElementById('habitModalReasonSection').style.display = 'none';
        document.getElementById('habitModalDetailSection').style.display = 'none';
        document.getElementById('habitModalCheckinSection').style.display = 'block';

        const btnSuccess = document.getElementById('modalBtnSuccess');
        const btnFailed = document.getElementById('modalBtnFailed');

        const newBtnSuccess = btnSuccess.cloneNode(true);
        const newBtnFailed = btnFailed.cloneNode(true);
        btnSuccess.replaceWith(newBtnSuccess);
        btnFailed.replaceWith(newBtnFailed);

        newBtnSuccess.addEventListener('click', () => {
            closeHabitActionModal();
            saveHabitRecord(habit.id, dateStr, 'success', '');
        });

        newBtnFailed.addEventListener('click', () => {
            openFailReasonModal(habit.id, dateStr);
        });

        document.getElementById('habitActionOverlay').classList.add('show');
    }

    function openRecordedDetailModal(habit, dateStr, status) {
        const rec = (habit.records && habit.records[dateStr]) || {};
        const badge = document.getElementById('habitModalBadge');
        const detailBox = document.getElementById('habitModalDetailBox');

        document.getElementById('habitModalTitle').innerText = `${habit.icon || '🏃'} ${habit.name}`;
        document.getElementById('habitModalSub').innerText = `Tanggal: ${formatIndoDate(dateStr)}`;

        document.getElementById('habitModalCheckinSection').style.display = 'none';
        document.getElementById('habitModalReasonSection').style.display = 'none';
        document.getElementById('habitModalDetailSection').style.display = 'block';

        if (status === 'success') {
            badge.className = 'habit-status-pill success';
            badge.innerText = '✅ Berhasil';
            detailBox.style.background = 'rgba(16, 185, 129, 0.14)';
            detailBox.style.borderColor = 'rgba(52, 211, 153, 0.3)';
            detailBox.style.color = '#a7f3d0';
            detailBox.innerHTML = 'Habit berhasil diselesaikan pada tanggal ini.';
        } else {
            badge.className = 'habit-status-pill failed';
            badge.innerText = '❌ Gagal';
            detailBox.style.background = 'rgba(239, 68, 68, 0.14)';
            detailBox.style.borderColor = 'rgba(248, 113, 113, 0.3)';
            detailBox.style.color = '#fecaca';
            const reasonText = rec.reason ? escapeHtml(rec.reason) : 'Tidak ada alasan tercatat.';
            detailBox.innerHTML = `<strong>Alasan Gagal:</strong><br>${reasonText}`;
        }

        document.getElementById('habitActionOverlay').classList.add('show');
    }

    window.handleCalendarCellClick = function (dateStr) {
        if (!selectedHabitId) return;
        const data = Storage.getUserData();
        const habit = (data.habits || []).find(h => String(h.id) === String(selectedHabitId));
        if (!habit) return;

        const todayStr = getTodayStr();
        const current = getEffectiveDayStatus(habit, dateStr, todayStr);

        if (current === 'missed' || current === 'pending') {
            openMissedCheckinModal(habit, dateStr, dateStr === todayStr);
            return;
        }

        if (current === 'success' || current === 'failed') {
            openRecordedDetailModal(habit, dateStr, current);
        }
    };

    function renderCalendar(habit, todayStr) {
        const monthNames = [
            'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
            'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
        ];
        document.getElementById('calMonthYearLabel').innerText = `${monthNames[viewMonth]} ${viewYear}`;

        const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const grid = document.getElementById('habitCalendarGrid');

        let html = '';
        for (let i = 0; i < firstDayOfWeek; i++) {
            html += `<div class="cal-day-cell empty"></div>`;
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const status = getEffectiveDayStatus(habit, dateStr, todayStr);
            const isToday = dateStr === todayStr;

            let cls = 'cal-day-cell';
            let clickAttr = '';
            let titleAttr = '';

            if (status === 'before' || status === 'future') {
                cls += ' disabled';
            } else {
                clickAttr = `onclick="handleCalendarCellClick('${dateStr}')"`;
                if (isToday) cls += ' is-today';
                if (status === 'success') {
                    cls += ' status-success';
                    titleAttr = 'title="Berhasil"';
                } else if (status === 'failed') {
                    cls += ' status-failed';
                    titleAttr = 'title="Gagal - Ketuk untuk lihat alasan"';
                } else if (status === 'missed') {
                    cls += ' status-missed';
                    titleAttr = 'title="Tidak Cek-in - Ketuk untuk isi"';
                } else {
                    titleAttr = 'title="Hari Ini - Belum Cek-in"';
                }
            }

            html += `<div class="${cls}" ${clickAttr} ${titleAttr}>${day}</div>`;
        }

        grid.innerHTML = html;
    }

    function renderFailHistory(habit) {
        const card = document.getElementById('failHistoryCard');
        const listEl = document.getElementById('failHistoryList');
        const records = (habit && habit.records) || {};

        const failedDates = Object.keys(records)
            .filter(dStr => records[dStr] && records[dStr].status === 'failed')
            .sort((a, b) => b.localeCompare(a));

        if (failedDates.length === 0) {
            card.style.display = 'none';
            listEl.innerHTML = '';
            return;
        }

        card.style.display = 'block';
        listEl.innerHTML = failedDates.map(dStr => {
            const reason = records[dStr].reason
                ? escapeHtml(records[dStr].reason)
                : 'Tidak ada keterangan alasan.';
            return `
                <div class="fail-history-item">
                    <div class="fail-history-date">❌ ${formatIndoDate(dStr)}</div>
                    <div class="fail-history-text">${reason}</div>
                </div>
            `;
        }).join('');
    }

    function renderHabitPage() {
        cleanLegacyAutoFailed();

        const data = Storage.getUserData();
        const habits = Array.isArray(data.habits) ? data.habits : [];
        const todayStr = getTodayStr();

        const emptyEl = document.getElementById('habitEmptyState');
        const contentEl = document.getElementById('habitTrackerContent');

        if (habits.length === 0) {
            emptyEl.style.display = 'block';
            contentEl.style.display = 'none';
            return;
        }

        emptyEl.style.display = 'none';
        contentEl.style.display = 'block';

        if (!selectedHabitId || !habits.some(h => String(h.id) === String(selectedHabitId))) {
            selectedHabitId = String(habits[0].id);
        }

        const selectorList = document.getElementById('habitSelectorList');
        selectorList.innerHTML = habits.map(h => {
            const isActive = String(h.id) === String(selectedHabitId);
            return `
                <button type="button" class="habit-chip ${isActive ? 'active' : ''}" onclick="selectHabit('${h.id}')">
                    <span>${escapeHtml(h.icon || '🏃')}</span>
                    <span>${escapeHtml(h.name)}</span>
                </button>
            `;
        }).join('');

        const activeHabit = habits.find(h => String(h.id) === String(selectedHabitId));
        document.getElementById('activeHabitIcon').innerText = activeHabit.icon || '🏃';
        document.getElementById('activeHabitName').innerText = activeHabit.name;
        document.getElementById('activeHabitStart').innerText = `Mulai: ${formatIndoDate(activeHabit.startDate)}`;

        // Status hari ini
        const todayStatus = getEffectiveDayStatus(activeHabit, todayStr, todayStr);
        const isLockedToday = todayStatus === 'success' || todayStatus === 'failed';
        const isBeforeStart = todayStatus === 'before';

        const badgeEl = document.getElementById('todayStatusBadge');
        const btnOk = document.getElementById('btnCheckSuccess');
        const btnFail = document.getElementById('btnCheckFailed');
        const todayReasonBox = document.getElementById('todayFailReasonBox');

        btnOk.classList.toggle('selected', todayStatus === 'success');
        btnFail.classList.toggle('selected', todayStatus === 'failed');
        btnOk.disabled = isLockedToday || isBeforeStart;
        btnFail.disabled = isLockedToday || isBeforeStart;

        if (todayStatus === 'success') {
            badgeEl.className = 'habit-status-pill success';
            badgeEl.innerText = '✅ Berhasil';
            todayReasonBox.style.display = 'none';
        } else if (todayStatus === 'failed') {
            badgeEl.className = 'habit-status-pill failed';
            badgeEl.innerText = '❌ Gagal';
            const todayRec = activeHabit.records && activeHabit.records[todayStr];
            const reasonTxt = todayRec && todayRec.reason ? escapeHtml(todayRec.reason) : '-';
            todayReasonBox.innerHTML = `<strong>Alasan Gagal:</strong> ${reasonTxt}`;
            todayReasonBox.style.display = 'block';
        } else if (isBeforeStart) {
            badgeEl.className = 'habit-status-pill pending';
            badgeEl.innerText = '📅 Belum Dimulai';
            todayReasonBox.style.display = 'none';
        } else {
            badgeEl.className = 'habit-status-pill pending';
            badgeEl.innerText = '⏳ Belum Cek-in';
            todayReasonBox.style.display = 'none';
        }

        // Statistik
        const stats = calculateHabitStats(activeHabit, todayStr);
        document.getElementById('statSuccessCount').innerText = stats.success;
        document.getElementById('statFailedCount').innerText = stats.failed;
        document.getElementById('statMissedCount').innerText = stats.missed;
        document.getElementById('statConsistencyPct').innerText = `${stats.pct}%`;
        document.getElementById('statStreakSub').innerText = `Streak ${stats.streak}h`;

        // Kalender & Riwayat Alasan Gagal
        renderCalendar(activeHabit, todayStr);
        renderFailHistory(activeHabit);

        // Daftar cek-in cepat semua habit
        const quickList = document.getElementById('allHabitsQuickList');
        quickList.innerHTML = habits.map(h => {
            const st = getEffectiveDayStatus(h, todayStr, todayStr);
            const hStats = calculateHabitStats(h, todayStr);
            const canCheck = h.startDate <= todayStr;
            const isLocked = st === 'success' || st === 'failed';

            return `
                <div class="quick-habit-row">
                    <div style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; cursor: pointer;" onclick="selectHabit('${h.id}')">
                        <span style="font-size: 20px;">${escapeHtml(h.icon || '🏃')}</span>
                        <div style="min-width: 0;">
                            <div style="font-size: 13px; font-weight: 700; color: var(--dark-grey); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                                ${escapeHtml(h.name)}
                            </div>
                            <div style="font-size: 11px; color: var(--grey);">
                                ✅ ${hStats.success} • ❌ ${hStats.failed} • ⚠️ ${hStats.missed} Tdk Cek-in
                            </div>
                        </div>
                    </div>
                    ${canCheck ? `
                        <div style="display: flex; gap: 5px; flex-shrink: 0;">
                            <button type="button" class="quick-mini-btn ok ${st === 'success' ? 'active' : ''}" ${isLocked ? 'disabled' : `onclick="setHabitDayStatus('${h.id}', '${todayStr}', 'success')"`}>✔</button>
                            <button type="button" class="quick-mini-btn no ${st === 'failed' ? 'active' : ''}" ${isLocked ? 'disabled' : `onclick="setHabitDayStatus('${h.id}', '${todayStr}', 'failed')"`}>✕</button>
                        </div>
                    ` : `<span style="font-size: 11px; color: var(--grey);">Mulai ${formatIndoDate(h.startDate)}</span>`}
                </div>
            `;
        }).join('');
    }

    window.editCurrentHabit = function () {
        if (!selectedHabitId) return;
        const data = Storage.getUserData();
        const habit = (data.habits || []).find(h => String(h.id) === String(selectedHabitId));
        if (!habit) return;

        switchTabHabit('buat');
        document.getElementById('formTitleHabit').innerText = 'Edit Habit';
        document.getElementById('btnSubmitHabit').innerText = 'Simpan Perubahan';
        document.getElementById('btnCancelEditHabit').style.display = 'inline-flex';

        document.getElementById('habitId').value = habit.id;
        document.getElementById('habitName').value = habit.name;
        document.getElementById('habitIcon').value = habit.icon || '🏃';
        document.getElementById('habitStartDate').value = habit.startDate || getTodayStr();
    };

    window.cancelEditHabit = function () {
        document.getElementById('habitId').value = '';
        document.getElementById('formTitleHabit').innerText = 'Buat Habit Baru';
        document.getElementById('btnSubmitHabit').innerText = 'Simpan Habit';
        document.getElementById('btnCancelEditHabit').style.display = 'none';
        document.getElementById('habitForm').reset();
        document.getElementById('habitIcon').value = '🏃';
        document.getElementById('habitStartDate').value = getTodayStr();
    };

    window.deleteCurrentHabit = function () {
        if (!selectedHabitId) return;
        AppModal.show({
            title: 'Hapus Habit',
            message: 'Yakin ingin menghapus habit beserta seluruh riwayat kalendernya?',
            type: 'confirm',
            icon: '🗑️',
            danger: true,
            confirmText: 'Hapus',
            onConfirm: () => {
                const data = Storage.getUserData();
                data.habits = (data.habits || []).filter(h => String(h.id) !== String(selectedHabitId));
                Storage.saveUserData(data);
                selectedHabitId = null;
                renderHabitPage();
                if (typeof AppToast === 'function') AppToast('Habit dihapus');
            }
        });
    };

    document.addEventListener('DOMContentLoaded', () => {
        const btnConfirmFail = document.getElementById('btnConfirmFailReason');
        if (btnConfirmFail) {
            btnConfirmFail.addEventListener('click', () => {
                if (!pendingFailTarget) return;
                const reasonVal = document.getElementById('habitFailReasonInput').value.trim();
                if (reasonVal.length < 3) {
                    if (typeof AppToast === 'function') {
                        AppToast('Isi alasan gagal minimal 3 karakter');
                    }
                    document.getElementById('habitFailReasonInput').focus();
                    return;
                }
                const target = { ...pendingFailTarget };
                closeHabitActionModal();
                saveHabitRecord(target.habitId, target.dateStr, 'failed', reasonVal);
            });
        }

        const actionOverlay = document.getElementById('habitActionOverlay');
        if (actionOverlay) {
            actionOverlay.addEventListener('click', (e) => {
                if (e.target === actionOverlay) {
                    closeHabitActionModal();
                }
            });
        }

        const habitForm = document.getElementById('habitForm');
        if (habitForm) {
            habitForm.addEventListener('submit', function (e) {
                e.preventDefault();
                const id = document.getElementById('habitId').value;
                const name = document.getElementById('habitName').value.trim();
                const icon = document.getElementById('habitIcon').value.trim() || '🏃';
                const startDate = document.getElementById('habitStartDate').value || getTodayStr();

                const data = Storage.getUserData();
                if (!Array.isArray(data.habits)) data.habits = [];

                if (id) {
                    const idx = data.habits.findIndex(h => String(h.id) === String(id));
                    if (idx !== -1) {
                        data.habits[idx].name = name;
                        data.habits[idx].icon = icon;
                        data.habits[idx].startDate = startDate;
                        delete data.habits[idx].color;
                        selectedHabitId = String(id);
                    }
                    cancelEditHabit();
                    if (typeof AppToast === 'function') AppToast('Habit diperbarui');
                } else {
                    const newId = 'habit_' + Date.now();
                    data.habits.push({
                        id: newId,
                        name: name,
                        icon: icon,
                        startDate: startDate,
                        records: {}
                    });
                    selectedHabitId = newId;
                    cancelEditHabit();
                    if (typeof AppToast === 'function') AppToast('Habit baru ditambahkan');
                }

                Storage.saveUserData(data);
                const startParts = startDate.split('-').map(Number);
                if (startParts.length === 3) {
                    viewYear = startParts[0];
                    viewMonth = startParts[1] - 1;
                }
                switchTabHabit('tracker');
            });
        }

        document.getElementById('habitStartDate').value = getTodayStr();
        renderHabitPage();
    });
})();