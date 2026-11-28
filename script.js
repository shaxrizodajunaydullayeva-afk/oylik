(() => {
    "use strict";

    const STORAGE_KEY = "smart-money-state-v1";
    const THEME_KEY = "smart-money-theme-v1";
    const DEFAULT_CATEGORIES = [
        { id: "transport", name: "Taksi va transport", emoji: "🚕", color: "#f3a05d" },
        { id: "food", name: "Ovqatlanish", emoji: "🍔", color: "#ef7f91" },
        { id: "coffee", name: "Kofe va ichimliklar", emoji: "☕", color: "#a77be3" },
        { id: "shopping", name: "Shopping", emoji: "🛍️", color: "#6d8fe8" },
        { id: "clothes", name: "Kiyim-kechak", emoji: "👕", color: "#51c4b1" },
        { id: "home", name: "Uy xarajatlari", emoji: "🏠", color: "#e5bd55" },
        { id: "education", name: "Ta’lim", emoji: "📚", color: "#57a9d8" },
        { id: "health", name: "Sog‘liq", emoji: "💊", color: "#ed7b77" },
        { id: "entertainment", name: "Ko‘ngilochar tadbirlar", emoji: "🎮", color: "#8d7ce2" },
        { id: "phone", name: "Telefon va internet", emoji: "📱", color: "#57bd83" },
        { id: "gifts", name: "Sovg‘alar", emoji: "🎁", color: "#dc78b4" },
        { id: "other", name: "Boshqa xarajatlar", emoji: "📦", color: "#92a0b7" }
    ];
    const INCOME_CATEGORIES = [
        { id: "salary", name: "Oylik maosh", emoji: "💼", color: "#42c99e" },
        { id: "extra-income", name: "Qo‘shimcha daromad", emoji: "💸", color: "#57a9d8" },
        { id: "bonus", name: "Bonus va sovg‘a", emoji: "🎁", color: "#a77be3" }
    ];
    const PALETTE = ["#f3a05d", "#ef7f91", "#a77be3", "#6d8fe8", "#51c4b1", "#e5bd55", "#57a9d8", "#ed7b77", "#8d7ce2", "#57bd83", "#dc78b4", "#92a0b7"];
    const $ = (selector, root = document) => root.querySelector(selector);
    const state = loadState();
    let activeMode = "income";
    let toastTimer = 0;
    let showAllTransactions = false;
    const elements = {
        backdrop: $("#modalBackdrop"), form: $("#transactionForm"), name: $("#entryName"), amount: $("#entryAmount"),
        category: $("#entryCategory"), date: $("#entryDate"), note: $("#entryNote"), error: $("#formError"),
        categoryField: $("#categoryField"), noteField: $("#noteField"), nameLabel: $("#nameLabel"),
        categoryCustom: $("#customCategoryField"), customName: $("#customCategory"), salaryBreakdown: $("#salaryBreakdown")
    };

    function loadState() {
        const fresh = { salary: 0, goal: { name: "Sayohat uchun", amount: 0 }, categories: DEFAULT_CATEGORIES.map(item => ({ ...item })), transactions: [] };
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return fresh;
            const saved = JSON.parse(raw);
            if (!saved || typeof saved !== "object") throw new Error("Saqlangan moliyaviy ma’lumotlar formati noto‘g‘ri.");
            const categoryList = Array.isArray(saved.categories) ? saved.categories : [];
            const categories = DEFAULT_CATEGORIES.map(item => ({ ...item }));
            categoryList.forEach((item, index) => {
                if (!item || typeof item.id !== "string" || typeof item.name !== "string" || !item.name.trim()) return;
                if (!categories.some(category => category.id === item.id)) categories.push({
                    id: item.id, name: item.name.slice(0, 30), emoji: typeof item.emoji === "string" ? item.emoji : "📦",
                    color: typeof item.color === "string" ? item.color : PALETTE[index % PALETTE.length]
                });
            });
            const transactions = Array.isArray(saved.transactions) ? saved.transactions.filter(transaction =>
                transaction && typeof transaction.id === "string" &&
                ["income", "expense", "saving"].includes(transaction.type) &&
                Number.isFinite(Number(transaction.amount)) && Number(transaction.amount) > 0 &&
                typeof transaction.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(transaction.date)
            ).map(transaction => ({
                id: transaction.id, type: transaction.type, name: String(transaction.name || "Operatsiya").slice(0, 60),
                amount: Number(transaction.amount), category: String(transaction.category || "other"),
                date: transaction.date, note: String(transaction.note || "").slice(0, 120)
            })) : [];
            return {
                salary: Number.isFinite(Number(saved.salary)) && Number(saved.salary) >= 0 ? Number(saved.salary) : 0,
                goal: {
                    name: typeof saved.goal?.name === "string" && saved.goal.name.trim() ? saved.goal.name.slice(0, 45) : "Sayohat uchun",
                    amount: Number.isFinite(Number(saved.goal?.amount)) && Number(saved.goal.amount) >= 0 ? Number(saved.goal.amount) : 0
                },
                categories, transactions
            };
        } catch (error) {
            console.error("Smart Money ma’lumotlarini o‘qib bo‘lmadi.", error);
            window.setTimeout(() => notify("Saqlangan ma’lumotlarni o‘qishda xatolik yuz berdi.", true), 0);
            return fresh;
        }
    }

    function persist() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                salary: state.salary, goal: state.goal, categories: state.categories, transactions: state.transactions
            }));
            return true;
        } catch (error) {
            console.error("Smart Money ma’lumotlarini saqlab bo‘lmadi.", error);
            notify("Ma’lumotni saqlab bo‘lmadi. Brauzer xotirasi to‘la yoki bloklangan bo‘lishi mumkin.", true);
            return false;
        }
    }

    function formatNumber(value) {
        return new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(Math.round(Number(value) || 0));
    }

    function money(value, includeUnit = true) {
        return `${formatNumber(value)}${includeUnit ? " so‘m" : ""}`;
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, character => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[character]);
    }

    function localDate(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }

    function monthKey(date = new Date()) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    }

    function monthTransactions(date = new Date()) {
        const key = monthKey(date);
        return state.transactions.filter(transaction => transaction.date.slice(0, 7) === key);
    }

    function categoryFor(id) {
        return [...INCOME_CATEGORIES, ...state.categories].find(category => category.id === id) ||
            { id, name: "Boshqa", emoji: "📦", color: "#92a0b7" };
    }

    function transactionBalance() {
        return state.transactions.reduce((total, transaction) => {
            if (transaction.type === "income") return total + transaction.amount;
            if (transaction.type === "expense") return total - transaction.amount;
            return total;
        }, 0);
    }

    function savingsTotal() {
        return state.transactions.reduce((total, transaction) =>
            transaction.type === "saving" ? total + transaction.amount : total, 0);
    }

    function ensureCurrentSalary() {
        if (state.salary <= 0) return;
        const id = `salary-${monthKey()}`;
        const existing = state.transactions.find(transaction => transaction.id === id);
        if (existing) {
            existing.amount = state.salary;
            return;
        }
        state.transactions.push({
            id, type: "income", name: "Oylik maosh", amount: state.salary, category: "salary",
            date: `${monthKey()}-01`, note: "Oylik maosh"
        });
    }

    function notify(message, error = false) {
        const toast = $("#toast");
        if (!toast) return;
        toast.textContent = message;
        toast.classList.toggle("error", error);
        toast.classList.add("show");
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => toast.classList.remove("show"), 3300);
    }

    function setTheme(theme) {
        document.documentElement.dataset.theme = theme;
        try {
            localStorage.setItem(THEME_KEY, theme);
        } catch (error) {
            console.error("Mavzu sozlamasini saqlab bo‘lmadi.", error);
        }
        $("#themeToggle").setAttribute("aria-label", theme === "dark" ? "Kunduzgi rejimni yoqish" : "Tungi rejimni yoqish");
    }

    function initializeTheme() {
        let theme = "light";
        try {
            theme = localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
        } catch (error) {
            console.error("Mavzu sozlamasini o‘qib bo‘lmadi.", error);
        }
        setTheme(theme);
    }

    function openModal(mode, options = {}) {
        activeMode = mode;
        elements.form.reset();
        elements.error.textContent = "";
        elements.date.value = localDate();
        elements.name.value = "";
        elements.amount.value = "";
        elements.note.value = "";
        elements.categoryCustom.hidden = true;
        elements.customName.value = "";
        elements.categoryField.hidden = false;
        elements.noteField.hidden = false;
        elements.salaryBreakdown.hidden = mode !== "salary";
        $("#entryDate").parentElement.hidden = false;
        $("#modalTitle").textContent = "";
        $("#modalIcon").textContent = mode === "expense" ? "↗" : mode === "saving" ? "✧" : mode === "salary" ? "💼" : mode === "goal" ? "🎯" : "↙";
        $("#modalKicker").textContent = mode === "salary" ? "MAOSH SOZLAMALARI" : mode === "goal" ? "MOLIYAVIY REJA" : "MOLIYAVIY QADAM";
        $("#modalDescription").textContent = "";
        $("#modalSubmit").innerHTML = "";

        if (mode === "goal") {
            $("#modalTitle").textContent = "Jamg‘arma maqsadi";
            $("#modalDescription").textContent = "Maqsadingiz nomi va kerakli summani belgilang.";
            elements.nameLabel.textContent = "Maqsad nomi";
            elements.name.placeholder = "Masalan, Yangi noutbuk";
            elements.name.value = state.goal.name;
            $("#entryAmount").previousElementSibling.textContent = "Maqsad summasi (so‘m)";
            elements.categoryField.hidden = true;
            elements.noteField.hidden = true;
            $("#entryDate").parentElement.hidden = true;
            $("#modalSubmit").textContent = "Maqsadni saqlash";
        } else {
            const config = {
                income: ["Yangi daromad", "Daromadlaringizni bir joyda saqlang.", "Daromad nomi", "Masalan, Frilans loyihasi", "Daromadni saqlash", "↙"],
                expense: ["Yangi xarajat", "Xarajatni kiriting va balansingizni kuzating.", "Xarajat nomi", "Masalan, Tushlik", "Xarajatni saqlash", "↗"],
                saving: ["Jamg‘armaga pul qo‘shish", `Mavjud mablag‘: ${money(Math.max(0, transactionBalance() - savingsTotal()))}.`, "Izoh", "Masalan, Oylik jamg‘arma", "Jamg‘armani saqlash", "✧"],
                salary: ["Oylik maosh", "30 kunlik oy va 365 kunlik yil asosida hisoblanadi.", "Oylik maosh", "Masalan, 8 000 000", "Maoshni saqlash", "💼"]
            }[mode];
            $("#modalTitle").textContent = config[0];
            $("#modalDescription").textContent = config[1];
            elements.nameLabel.textContent = config[2];
            elements.name.placeholder = config[3];
            $("#modalSubmit").textContent = config[4];
            $("#modalIcon").textContent = config[5];
            if (mode === "salary") {
                elements.name.value = "Oylik maosh";
                elements.amount.value = state.salary || "";
                elements.name.readOnly = true;
                elements.categoryField.hidden = true;
                elements.noteField.hidden = true;
                $("#entryDate").parentElement.hidden = true;
                updateSalaryPreview();
            } else {
                elements.name.readOnly = false;
                populateEntryCategories(mode);
                if (mode === "income") elements.category.value = "extra-income";
                if (mode === "expense") elements.category.value = "other";
                if (mode === "saving") elements.categoryField.hidden = true;
            }
        }
        elements.backdrop.hidden = false;
        document.body.classList.add("modal-open");
        window.setTimeout(() => (mode === "salary" ? elements.amount : elements.name).focus(), 30);
    }

    function closeModal() {
        if (elements.backdrop.hidden) return;
        elements.backdrop.hidden = true;
        document.body.classList.remove("modal-open");
    }

    function populateEntryCategories(mode) {
        const options = mode === "income" ? [...INCOME_CATEGORIES, ...state.categories] : state.categories;
        elements.category.innerHTML = options.map(category =>
            `<option value="${escapeHtml(category.id)}">${escapeHtml(category.emoji)} ${escapeHtml(category.name)}</option>`
        ).join("") + '<option value="__new">＋ Yangi kategoriya yaratish</option>';
    }

    function updateSalaryPreview() {
        const salary = Math.max(0, Number(elements.amount.value) || 0);
        $("#dailySalary").textContent = money(salary / 30);
        $("#weeklySalary").textContent = money(salary / 30 * 7);
        $("#yearlySalary").textContent = money(salary / 30 * 365);
    }

    function addTransaction(transaction) {
        state.transactions.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...transaction });
    }

    function handleSubmit(event) {
        event.preventDefault();
        elements.error.textContent = "";
        const amount = Number(elements.amount.value);
        if (activeMode === "goal") {
            const name = elements.name.value.trim();
            if (!name) return showFormError("Maqsad nomini kiriting.");
            if (!Number.isSafeInteger(amount) || amount < 0) return showFormError("Maqsad summasini to‘g‘ri kiriting.");
            state.goal = { name, amount };
            if (!persist()) return;
            closeModal();
            renderAll();
            notify("Jamg‘arma maqsadi saqlandi.");
            return;
        }
        if (!Number.isSafeInteger(amount) || amount <= 0) return showFormError("Miqdorni butun so‘mda, noldan katta qilib kiriting.");
        if (activeMode === "salary") {
            state.salary = amount;
            ensureCurrentSalary();
            if (!persist()) return;
            closeModal();
            renderAll();
            notify("Oylik maoshingiz saqlandi.");
            return;
        }
        const date = elements.date.value;
        if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return showFormError("Operatsiya sanasini tanlang.");
        if (activeMode === "saving" && amount > Math.max(0, transactionBalance() - savingsTotal())) {
            return showFormError("Jamg‘arma miqdori mavjud mablag‘dan oshmasligi kerak.");
        }
        const name = elements.name.value.trim() || (activeMode === "saving" ? "Jamg‘armaga o‘tkazma" : "");
        if (!name) return showFormError("Operatsiya nomini kiriting.");
        let category = activeMode === "saving" ? "saving" : elements.category.value;
        if (category === "__new") {
            const categoryName = elements.customName.value.trim();
            if (!categoryName) return showFormError("Yangi kategoriya nomini kiriting.");
            const id = `custom-${Date.now()}`;
            const custom = { id, name: categoryName.slice(0, 30), emoji: "📦", color: PALETTE[state.categories.length % PALETTE.length] };
            state.categories.push(custom);
            category = id;
        }
        addTransaction({
            type: activeMode, name, amount, category, date,
            note: elements.note.value.trim().slice(0, 120)
        });
        if (!persist()) return;
        closeModal();
        renderAll();
        notify(activeMode === "expense" ? "Xarajat balansdan ayrildi." : activeMode === "saving" ? "Jamg‘arma hisobingiz yangilandi." : "Daromad saqlandi.");
    }

    function showFormError(message) {
        elements.error.textContent = message;
    }

    function renderSummary() {
        const month = monthTransactions();
        const income = month.reduce((sum, item) => item.type === "income" ? sum + item.amount : sum, 0);
        const expense = month.reduce((sum, item) => item.type === "expense" ? sum + item.amount : sum, 0);
        const balance = transactionBalance();
        const saved = savingsTotal();
        $("#totalBalance").innerHTML = `${money(balance, false)} <small>so‘m</small>`;
        $("#monthlyIncome").innerHTML = `${money(income, false)} <small>so‘m</small>`;
        $("#monthlyExpense").innerHTML = `${money(expense, false)} <small>so‘m</small>`;
        $("#availableBalance").innerHTML = `${money(balance - saved, false)} <small>so‘m</small>`;
        $("#savingsBalance").innerHTML = `${money(saved, false)} <small>so‘m</small>`;
        $("#incomeCount").textContent = `${month.filter(item => item.type === "income").length} ta kirim`;
        $("#expenseCount").textContent = `${month.filter(item => item.type === "expense").length} ta xarajat`;
        const percent = state.goal.amount > 0 ? Math.min(100, Math.round(saved / state.goal.amount * 100)) : 0;
        $("#goalName").textContent = state.goal.name;
        $("#goalSummary").textContent = state.goal.amount > 0 ? `${money(state.goal.amount)} maqsad` : "Maqsad summasini belgilang";
        $("#goalPercent").textContent = `${percent}%`;
        $("#goalProgress").style.width = `${percent}%`;
        $("#goalSaved").textContent = money(saved);
        $("#goalTarget").textContent = `Maqsad: ${money(state.goal.amount)}`;
        $("#savingsCaption").textContent = state.goal.amount > 0 ? `${percent}% maqsadga erishildi` : "Jamg‘arma hisobingiz";
        $("#monthTag").textContent = new Intl.DateTimeFormat("uz-UZ", { month: "long", year: "numeric" }).format(new Date()).toUpperCase();
        $("#transactionCount").textContent = state.transactions.length;
    }

    function renderCategoryNavigation() {
        $("#sidebarCategories").innerHTML = state.categories.map(category =>
            `<div class="side-category"><span class="side-category-emoji">${escapeHtml(category.emoji)}</span><span>${escapeHtml(category.name)}</span></div>`
        ).join("");
        const currentValue = $("#categoryFilter").value;
        $("#categoryFilter").innerHTML = '<option value="all">Barcha kategoriyalar</option>' +
            [...INCOME_CATEGORIES, ...state.categories].map(category =>
                `<option value="${escapeHtml(category.id)}">${escapeHtml(category.name)}</option>`
            ).join("");
        if ([...$("#categoryFilter").options].some(option => option.value === currentValue)) $("#categoryFilter").value = currentValue;
    }

    function chartData(days) {
        const today = new Date();
        const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        start.setDate(start.getDate() - days + 1);
        return Array.from({ length: days }, (_, index) => {
            const date = new Date(start);
            date.setDate(start.getDate() + index);
            const key = localDate(date);
            const daily = state.transactions.filter(item => item.date === key);
            return {
                date, key,
                income: daily.reduce((sum, item) => item.type === "income" ? sum + item.amount : sum, 0),
                expense: daily.reduce((sum, item) => item.type === "expense" ? sum + item.amount : sum, 0)
            };
        });
    }

    function renderLineChart() {
        const days = $("#trendPeriod").value === "week" ? 7 : 30;
        const data = chartData(days);
        const width = 620, height = 190, left = 43, right = 10, top = 14, bottom = 25;
        const plotWidth = width - left - right, plotHeight = height - top - bottom;
        const max = Math.max(1, ...data.flatMap(item => [item.income, item.expense]));
        const scaleMax = max * 1.18;
        const point = (index, value) => ({
            x: left + (days === 1 ? plotWidth / 2 : index * plotWidth / (days - 1)),
            y: top + plotHeight - value / scaleMax * plotHeight
        });
        const lines = (type, className) => {
            const points = data.map((item, index) => point(index, item[type]));
            const path = points.map((position, index) => `${index ? "L" : "M"}${position.x.toFixed(1)},${position.y.toFixed(1)}`).join(" ");
            const first = points[0], last = points[points.length - 1];
            const area = `${path} L${last.x.toFixed(1)},${(top + plotHeight).toFixed(1)} L${first.x.toFixed(1)},${(top + plotHeight).toFixed(1)} Z`;
            const markers = points.map((position, index) => {
                if (days === 30 && index % 5 !== 0 && index !== days - 1) return "";
                return `<circle class="chart-point chart-point-${type}" cx="${position.x.toFixed(1)}" cy="${position.y.toFixed(1)}" r="3"><title>${escapeHtml(data[index].key)}: ${money(data[index][type])}</title></circle>`;
            }).join("");
            return `<path class="chart-fill-${type}" d="${area}"></path><path class="chart-line-${type}" d="${path}"></path>${markers}`;
        };
        const grid = Array.from({ length: 4 }, (_, index) => {
            const value = scaleMax * (3 - index) / 3;
            const y = top + plotHeight * index / 3;
            return `<line class="chart-gridline" x1="${left}" y1="${y}" x2="${width - right}" y2="${y}"></line><text class="chart-label" x="0" y="${y + 3}">${compact(value)}</text>`;
        }).join("");
        const stride = days === 7 ? 1 : 5;
        const labels = data.map((item, index) => {
            if (index % stride !== 0 && index !== days - 1) return "";
            const position = point(index, 0);
            return `<text class="chart-label" text-anchor="middle" x="${position.x}" y="${height - 4}">${days === 7 ? new Intl.DateTimeFormat("uz-UZ", { weekday: "short" }).format(item.date) : `${item.date.getDate()} ${new Intl.DateTimeFormat("uz-UZ", { month: "short" }).format(item.date)}`}</text>`;
        }).join("");
        $("#lineChart").innerHTML = `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="incomeGradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#42c99e" stop-opacity=".2"></stop><stop offset="1" stop-color="#42c99e" stop-opacity="0"></stop></linearGradient><linearGradient id="expenseGradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f2a36a" stop-opacity=".18"></stop><stop offset="1" stop-color="#f2a36a" stop-opacity="0"></stop></linearGradient></defs>${grid}${lines("income", "income")}${lines("expense", "expense")}${labels}</svg>`;
        const periodIncome = data.reduce((sum, item) => sum + item.income, 0);
        const periodExpense = data.reduce((sum, item) => sum + item.expense, 0);
        $("#chartPeriodTotal").textContent = `${money(periodIncome - periodExpense)} sof`;
    }

    function compact(value) {
        const rounded = Math.round(value);
        if (rounded >= 1000000000) return `${(rounded / 1000000000).toFixed(1)} mlrd`;
        if (rounded >= 1000000) return `${(rounded / 1000000).toFixed(1)} mln`;
        if (rounded >= 1000) return `${Math.round(rounded / 1000)} ming`;
        return formatNumber(rounded);
    }

    function renderDonut() {
        const monthExpenses = monthTransactions().filter(item => item.type === "expense");
        const totals = new Map();
        monthExpenses.forEach(item => totals.set(item.category, (totals.get(item.category) || 0) + item.amount));
        const entries = [...totals.entries()].sort((a, b) => b[1] - a[1]);
        const total = entries.reduce((sum, entry) => sum + entry[1], 0);
        let current = 0;
        const gradient = entries.map(([id, value]) => {
            const category = categoryFor(id);
            const start = current;
            current += value / (total || 1) * 360;
            return `${category.color} ${start.toFixed(1)}deg ${current.toFixed(1)}deg`;
        });
        $("#donutChart").style.background = total ? `conic-gradient(${gradient.join(",")})` : "conic-gradient(var(--line) 0deg 360deg)";
        $("#donutTotal").textContent = compact(total);
        $("#categoryLegend").innerHTML = entries.length ? entries.slice(0, 6).map(([id, value]) => {
            const category = categoryFor(id);
            return `<div class="legend-item"><i class="legend-swatch" style="background:${category.color}"></i><span>${escapeHtml(category.name)}</span><strong>${Math.round(value / total * 100)}%</strong></div>`;
        }).join("") : '<div class="chart-empty">Bu oycha xarajat kiritilmagan</div>';
    }

    function renderBarChart() {
        const items = monthTransactions();
        const income = items.reduce((sum, item) => item.type === "income" ? sum + item.amount : sum, 0);
        const expense = items.reduce((sum, item) => item.type === "expense" ? sum + item.amount : sum, 0);
        const max = Math.max(income, expense, 1);
        const incomeHeight = Math.max(income ? 7 : 3, income / max * 100);
        const expenseHeight = Math.max(expense ? 7 : 3, expense / max * 100);
        $("#barChart").innerHTML = `
            <div class="bar-group"><span class="bar-value">${compact(income)}</span><div class="bar-pair"><div class="bar bar-income" style="height:${incomeHeight}%" title="Daromad: ${money(income)}"></div></div><span class="bar-label">Daromad</span></div>
            <div class="bar-group"><span class="bar-value">${compact(expense)}</span><div class="bar-pair"><div class="bar bar-expense" style="height:${expenseHeight}%" title="Xarajat: ${money(expense)}"></div></div><span class="bar-label">Xarajat</span></div>`;
    }

    function renderTransactions() {
        const type = $("#typeFilter").value;
        const category = $("#categoryFilter").value;
        const query = $("#historySearch").value.trim().toLocaleLowerCase("uz");
        const direction = $("#sortOrder").value === "oldest" ? 1 : -1;
        const filtered = state.transactions.filter(transaction => {
            if (type !== "all" && transaction.type !== type) return false;
            if (category !== "all" && transaction.category !== category) return false;
            const categoryName = categoryFor(transaction.category).name.toLocaleLowerCase("uz");
            return !query || `${transaction.name} ${transaction.note} ${categoryName}`.toLocaleLowerCase("uz").includes(query);
        }).sort((a, b) => direction * (a.date.localeCompare(b.date) || a.id.localeCompare(b.id)));
        const visible = showAllTransactions ? filtered : filtered.slice(0, 6);
        const list = $("#transactionList");
        list.innerHTML = visible.map(transaction => {
            const categoryInfo = categoryFor(transaction.category);
            const icon = transaction.type === "saving" ? "✧" : categoryInfo.emoji;
            const typeName = transaction.type === "income" ? "Daromad" : transaction.type === "expense" ? "Xarajat" : "Jamg‘arma";
            const amountClass = transaction.type === "income" ? "amount-income" : transaction.type === "expense" ? "amount-expense" : "amount-saving";
            const prefix = transaction.type === "income" ? "+" : transaction.type === "expense" ? "−" : "";
            const date = new Intl.DateTimeFormat("uz-UZ", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${transaction.date}T12:00:00`));
            const meta = transaction.category === "salary" ? typeName : `${categoryInfo.name} · ${typeName}`;
            return `<article class="transaction-row"><div class="transaction-main"><span class="transaction-icon">${escapeHtml(icon)}</span><div class="transaction-text"><strong>${escapeHtml(transaction.name)}</strong><small>${escapeHtml(meta)} · ${escapeHtml(date)}${transaction.note ? ` · ${escapeHtml(transaction.note)}` : ""}</small></div></div><div class="transaction-amount"><strong class="${amountClass}">${prefix}${money(transaction.amount)}</strong><small>${escapeHtml(typeName)}</small></div></article>`;
        }).join("");
        $("#emptyState").hidden = filtered.length > 0;
        list.hidden = filtered.length === 0;
        $("#showAllHistory").hidden = filtered.length <= 6;
        $("#showAllHistory").textContent = showAllTransactions ? "Qisqartirish ↑" : "Barchasini ko‘rish ↗";
    }

    function renderAll() {
        renderSummary();
        renderCategoryNavigation();
        renderLineChart();
        renderDonut();
        renderBarChart();
        renderTransactions();
    }

    function bindEvents() {
        $("#addIncomeTop").addEventListener("click", () => openModal("income"));
        $("#salarySettings").addEventListener("click", () => openModal("salary"));
        $("#editGoal").addEventListener("click", () => openModal("goal"));
        $("#addSavings").addEventListener("click", () => openModal("saving"));
        $("#emptyAddIncome").addEventListener("click", () => openModal("income"));
        $("#showAllHistory").addEventListener("click", event => {
            event.preventDefault();
            showAllTransactions = !showAllTransactions;
            renderTransactions();
        });
        $("#themeToggle").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
        $("#trendPeriod").addEventListener("change", renderLineChart);
        ["typeFilter", "categoryFilter", "sortOrder"].forEach(id => $(`#${id}`).addEventListener("change", () => {
            showAllTransactions = false;
            renderTransactions();
        }));
        $("#historySearch").addEventListener("input", () => {
            showAllTransactions = false;
            renderTransactions();
        });
        elements.form.addEventListener("submit", handleSubmit);
        elements.amount.addEventListener("input", () => {
            if (activeMode === "salary") updateSalaryPreview();
        });
        elements.category.addEventListener("change", () => {
            const custom = elements.category.value === "__new";
            elements.categoryCustom.hidden = !custom;
            if (custom) elements.customName.focus();
        });
        $("#modalClose").addEventListener("click", closeModal);
        elements.backdrop.addEventListener("click", event => {
            if (event.target === elements.backdrop && state.salary > 0) closeModal();
        });
        document.addEventListener("keydown", event => {
            if (event.key === "Escape" && state.salary > 0) closeModal();
        });
        $("#mobileMenu").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
        document.querySelectorAll(".side-link").forEach(link => link.addEventListener("click", () => $("#sidebar").classList.remove("open")));
        document.addEventListener("click", event => {
            if (window.innerWidth <= 920 && $("#sidebar").classList.contains("open") &&
                !$("#sidebar").contains(event.target) && !$("#mobileMenu").contains(event.target)) $("#sidebar").classList.remove("open");
        });
    }

    function initialize() {
        initializeTheme();
        const today = new Date();
        $("#todayLabel").textContent = new Intl.DateTimeFormat("uz-UZ", { day: "numeric", month: "long", year: "numeric" }).format(today);
        $("#yearLabel").textContent = today.getFullYear();
        ensureCurrentSalary();
        if (state.salary > 0) persist();
        renderAll();
        bindEvents();
        if (state.salary <= 0) window.setTimeout(() => openModal("salary"), 300);
    }

    initialize();
})();