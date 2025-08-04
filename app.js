document.addEventListener('DOMContentLoaded', () => {

  /* ========== 0. KONFIGURASI & STATE ========== */
  const config = {
    CLIENT_ID: '547975170946-7aegh9engdsmodu69ut5m8g8viq5qs96.apps.googleusercontent.com',
    SHEETBEST_URL: 'https://api.sheetbest.com/sheets/7a37c56a-d79f-4d97-b441-fe4f049dca89',
    ENABLE_REMINDERS: true
  };

  const state = {
    googleUser: null,
    transactions: [],
    budgets: [],
    wallets: [],
    goals: [],
    shared: [],
    activeTab: 'dashboard',
    chart: null,
  };

  const ui = {
      loader: document.getElementById('loader'),
      loginScreen: document.getElementById('loginScreen'),
      app: document.getElementById('app'),
      userPill: document.getElementById('userPill'),
      userImg: document.getElementById('userImg'),
      userName: document.getElementById('userName'),
      logoutBtn: document.getElementById('logoutBtn'),
      navButtons: document.querySelectorAll('nav button'),
  };

  /* ========== 1. OTENTIKASI ========== */
  window.handleCredentialResponse = (response) => {
    const data = parseJwt(response.credential);
    state.googleUser = { id: data.sub, name: data.name, email: data.email, picture: data.picture };
    initializeApp();
  };

  function parseJwt(token) {
    return JSON.parse(atob(token.split('.')[1]));
  }

  ui.logoutBtn.onclick = () => {
    google.accounts.id.disableAutoSelect();
    location.reload();
  };

  /* ========== 2. LAPISAN DATA (API) ========== */
  const db = {
    async get(table) {
      try {
        const res = await fetch(`${config.SHEETBEST_URL}/tabs/${table}`);
        if (!res.ok) throw new Error(`Failed to fetch ${table}`);
        return await res.json();
      } catch (error) {
        console.error("API Error:", error);
        alert(`Could not load data for ${table}. Please check your SheetBest connection.`);
        return [];
      }
    },
    async post(table, row) {
      try {
        await fetch(`${config.SHEETBEST_URL}/tabs/${table}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([row])
        });
      } catch (error) {
        console.error("API POST Error:", error);
        alert(`Could not save data for ${table}. Please check your connection.`);
      }
    },
  };

  /* ========== 3. INISIALISASI APLIKASI ========== */
  async function initializeApp() {
    ui.loginScreen.classList.add('hidden');
    ui.app.classList.remove('hidden');
    ui.userPill.classList.remove('hidden');
    ui.userImg.src = state.googleUser.picture;
    ui.userName.textContent = state.googleUser.name;
    
    showLoader(true);
    await loadAllData();
    showLoader(false);

    setupEventListeners();
    handleSharedInvitation(); // Cek jika ada undangan
    render();
    if (config.ENABLE_REMINDERS) initReminders();
  }
  
  function showLoader(isLoading) {
      ui.loader.classList.toggle('hidden', !isLoading);
  }

  async function loadAllData() {
    const [transactions, budgets, wallets, goals, shared] = await Promise.all([
      db.get('transactions'),
      db.get('budgets'),
      db.get('wallets'),
      db.get('goals'),
      db.get('shared')
    ]);
    state.transactions = transactions.map(t => ({...t, amount: Number(t.amount)}));
    state.budgets = budgets.map(b => ({...b, limit: Number(b.limit)}));
    state.wallets = wallets.map(w => ({...w, balance: Number(w.balance)}));
    state.goals = goals.map(g => ({...g, target: Number(g.target)}));
    state.shared = shared;
  }

  /* ========== 4. ROUTING & RENDERING ========== */
  function setupEventListeners() {
    ui.navButtons.forEach(btn => {
      btn.onclick = () => {
        state.activeTab = btn.dataset.tab;
        render();
      };
    });
    document.getElementById('exportBtn').onclick = exportToCSV;
  }
  
  function render() {
    ui.navButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === state.activeTab));
    document.querySelectorAll('.tab').forEach(t => t.classList.add('hidden'));
    
    const activeTabElement = document.getElementById(state.activeTab);
    activeTabElement.classList.remove('hidden');
    
    switch(state.activeTab) {
        case 'dashboard': renderDashboard(); break;
        case 'transactions': renderTransactions(); break;
        case 'budgets': renderBudgets(); break;
        case 'goals': renderGoals(); break;
        case 'wallets': renderWallets(); break;
        case 'shared': renderShared(); break;
    }
  }

  /* ========== 5. LOGIC & FUNGSI UTAMA ========== */

  // --- Dashboard ---
  function renderDashboard() {
    const incThisMonth = state.transactions.filter(t => t.type === 'Income' && thisMonth(t.date)).reduce((s, t) => s + t.amount, 0);
    const expThisMonth = state.transactions.filter(t => t.type === 'Expense' && thisMonth(t.date)).reduce((s, t) => s + t.amount, 0);
    const totalBalance = state.wallets.reduce((s, w) => s + w.balance, 0);

    document.getElementById('balance').textContent = formatCurrency(totalBalance);
    document.getElementById('incMonth').textContent = formatCurrency(incThisMonth);
    document.getElementById('expMonth').textContent = formatCurrency(expThisMonth);
    renderDashboardChart();
  }

  function renderDashboardChart() { /* ... (fungsi ini tidak berubah) ... */ }

  // --- Transactions ---
  function renderTransactions() { /* ... (fungsi ini tidak berubah) ... */ }
  async function handleAddTransaction(e) { /* ... (fungsi ini tidak berubah) ... */ }
  function populateCategoryDatalist() { /* ... (fungsi ini tidak berubah) ... */ }

  // --- Budgets ---
  function renderBudgets() {
    const container = document.getElementById('budgets');
    container.innerHTML = `
      <h2>Budgets</h2>
      <form id="budgetForm" class="card">
        <input name="category" placeholder="Category (e.g., Makanan)" required/>
        <input name="limit" type="number" step="0.01" placeholder="Monthly Limit" required/>
        <button type="submit">Set Budget</button>
      </form>
      <h2>Your Budgets</h2>
      <div id="budgetList"></div>
    `;

    const budgetList = document.getElementById('budgetList');
    if (state.budgets.length === 0) {
        budgetList.innerHTML = `<p class="card">No budgets set yet.</p>`;
    } else {
        state.budgets.forEach(b => {
            const spent = state.transactions
                .filter(t => t.category === b.category && thisMonth(t.date))
                .reduce((sum, t) => sum + t.amount, 0);
            const percentage = (spent / b.limit) * 100;
            const item = document.createElement('div');
            item.className = 'card';
            item.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                    <strong>${b.category}</strong>
                    <span>${formatCurrency(spent)} / ${formatCurrency(b.limit)}</span>
                </div>
                <progress value="${percentage}" max="100" style="width: 100%;"></progress>
                <div style="text-align: right; font-size: 0.9rem; color: ${percentage > 100 ? 'var(--danger-color)' : 'var(--text-secondary)'};">
                    ${percentage.toFixed(0)}%
                </div>
            `;
            budgetList.appendChild(item);
        });
    }
    document.getElementById('budgetForm').onsubmit = handleAddBudget;
  }

  async function handleAddBudget(e) {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const newBudget = Object.fromEntries(fd.entries());
    newBudget.limit = Number(newBudget.limit);

    showLoader(true);
    await db.post('budgets', newBudget);
    state.budgets.push(newBudget);
    showLoader(false);

    form.reset();
    renderBudgets();
  }

  // --- Goals ---
  function renderGoals() {
    const container = document.getElementById('goals');
    container.innerHTML = `
        <h2>Savings Goals</h2>
        <form id="goalForm" class="card">
            <input name="label" placeholder="Goal Name (e.g., Laptop Baru)" required />
            <input name="target" type="number" step="0.01" placeholder="Target Amount" required />
            <button type="submit">Add Goal</button>
        </form>
        <h2>Your Goals</h2>
        <div id="goalCardsContainer" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 1.5rem;"></div>
    `;
    const goalCardsContainer = document.getElementById('goalCardsContainer');
    if (state.goals.length === 0) {
        goalCardsContainer.innerHTML = `<p class="card">No goals set yet.</p>`;
    } else {
        state.goals.forEach(g => {
            const saved = state.transactions
                .filter(t => t.category.toLowerCase() === 'saving' && t.note && t.note.toLowerCase().includes(g.label.toLowerCase()))
                .reduce((sum, t) => sum + t.amount, 0);
            const percentage = (saved / g.target) * 100;

            const card = document.createElement('div');
            card.className = 'card';
            card.innerHTML = `
                <h4>${g.label}</h4>
                <progress value="${percentage}" max="100" style="width:100%"></progress>
                <div>
                    <strong>${formatCurrency(saved)}</strong> / ${formatCurrency(g.target)}
                    <span style="float:right; font-weight: bold;">${percentage.toFixed(0)}%</span>
                </div>
            `;
            goalCardsContainer.appendChild(card);
        });
    }
    document.getElementById('goalForm').onsubmit = handleAddGoal;
  }
  
  async function handleAddGoal(e) { /* ... (mirip dengan handleAddBudget) ... */ }

  // --- Wallets ---
  function renderWallets() {
    const container = document.getElementById('wallets');
    container.innerHTML = `
      <h2>Wallets / Accounts</h2>
      <form id="walletForm" class="card">
        <input name="name" placeholder="Account Name (e.g., BCA, GoPay)" required/>
        <input name="balance" type="number" step="0.01" placeholder="Current Balance" required/>
        <button type="submit">Add Wallet</button>
      </form>
      <h2>Your Wallets</h2>
      <div class="table-container">
        <table id="walletTable">
            <thead><tr><th>Name</th><th>Balance</th></tr></thead>
            <tbody></tbody>
        </table>
      </div>
    `;

    const tbody = document.querySelector('#walletTable tbody');
    if (state.wallets.length === 0) {
        tbody.innerHTML = `<tr><td colspan="2" style="text-align:center;">No wallets added yet.</td></tr>`;
    } else {
        state.wallets.forEach(w => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${w.name}</td><td>${formatCurrency(w.balance)}</td>`;
            tbody.appendChild(tr);
        });
    }
    document.getElementById('walletForm').onsubmit = handleAddWallet;
  }
  
  async function handleAddWallet(e) {
      e.preventDefault();
      const form = e.target;
      const fd = new FormData(form);
      const newWallet = Object.fromEntries(fd.entries());
      newWallet.balance = Number(newWallet.balance);

      showLoader(true);
      await db.post('wallets', newWallet);
      state.wallets.push(newWallet);
      showLoader(false);

      form.reset();
      renderWallets();
      renderDashboard(); // Update dashboard karena total balance berubah
  }

  // --- Shared ---
  function renderShared() {
      const container = document.getElementById('shared');
      const isSharing = state.shared.some(s => s.owner === state.googleUser.email || s.email === state.googleUser.email);
      let shareStatus = 'You are not sharing your finances with anyone.';
      if (isSharing) {
          const partners = state.shared
            .filter(s => s.owner === state.googleUser.email)
            .map(s => s.email)
            .join(', ');
          shareStatus = partners ? `You are sharing with: ${partners}` : 'You have joined another user\'s finance hub.';
      }

      container.innerHTML = `
        <h2>Shared Finances</h2>
        <div class="card">
            <p>${shareStatus}</p>
            <button id="inviteBtn">Invite Partner to Share</button>
        </div>
      `;
      document.getElementById('inviteBtn').onclick = handleInvite;
  }

  function handleInvite() {
      const email = prompt("Enter your partner's email address:");
      if (!email) return;
      const inviteLink = `${location.origin}${location.pathname}?join=${state.googleUser.email}`;
      navigator.clipboard.writeText(inviteLink).then(() => {
          alert(`Invite link copied to clipboard! Send it to ${email}.\n\n${inviteLink}`);
      });
  }

  function handleSharedInvitation() {
      const urlParams = new URLSearchParams(location.search);
      const joinOwnerEmail = urlParams.get('join');
      if (joinOwnerEmail) {
          const newShare = { owner: joinOwnerEmail, email: state.googleUser.email };
          db.post('shared', newShare).then(() => {
              state.shared.push(newShare);
              alert(`Success! You are now sharing finances with ${joinOwnerEmail}.`);
              // Hapus parameter dari URL
              history.replaceState(null, '', location.pathname);
              render();
          });
      }
  }
  
  function checkBudgetAlert(txRow) { /* ... (fungsi ini tidak berubah) ... */ }
  function exportToCSV() { /* ... (fungsi ini tidak berubah) ... */ }
  function formatCurrency(n) { /* ... (fungsi ini tidak berubah) ... */ }
  function thisMonth(d) { /* ... (fungsi ini tidak berubah) ... */ }
  function initReminders() { /* ... (fungsi ini tidak berubah) ... */ }
});