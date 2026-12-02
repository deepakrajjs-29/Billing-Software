<div align="center">

<img src="./assets/hero.svg" alt="BMS - Business Management Software" width="100%" />

<br/>

**An open-source business management foundation for founders and developers.**<br/>
Products, inventory, billing/POS, purchases, returns and reports in one full-stack app.<br/>
Fork it, reshape it around your business, ship your own software.

<br/>

<a href="https://billingg-web.onrender.com"><img src="https://img.shields.io/badge/▶_Live_Demo-6366F1?style=for-the-badge" alt="Live Demo" /></a>
<a href="https://billingg-api.onrender.com/api/docs"><img src="https://img.shields.io/badge/API_Docs-0EA5E9?style=for-the-badge" alt="API Docs" /></a>
<a href="https://github.com/deepakrajjs-29/Billing-Software"><img src="https://img.shields.io/github/stars/deepakrajjs-29/Billing-Software?style=for-the-badge&logo=github&label=Star&color=F59E0B" alt="Stars" /></a>
<a href="https://github.com/deepakrajjs-29/Billing-Software/fork"><img src="https://img.shields.io/github/forks/deepakrajjs-29/Billing-Software?style=for-the-badge&logo=github&label=Fork&color=10B981" alt="Forks" /></a>

</div>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🎯 Who is this for?

| 🏪 Business owners | 🚀 Startup founders | 💻 Developers |
| :--- | :--- | :--- |
| Explore a ready starting point for products, stock, billing and day-to-day operations. | Skip the blank page. Use BMS as the base for your own business software and customise from there. | Fork it, read a clean React + FastAPI + PostgreSQL codebase, add features and contribute. |

> [!NOTE]
> BMS is a customisable open-source foundation, not a one-size-fits-all commercial product. Adapt it to your own requirements.

<img src="./assets/divider.svg" width="100%" alt="" />

## 🎬 See it in action

<div align="center">
  <a href="https://billingg-web.onrender.com">
    <img src="./assets/pos-demo.svg" alt="Animated illustration of the BMS billing flow" width="100%" />
  </a>
  <br/>
  <sub>Add items, watch the total update, take payment. <a href="https://billingg-web.onrender.com"><b>Try the real thing →</b></a></sub>
</div>

<!--
  TIP: replace or add real screenshots / a screen-recording GIF here.
  <img src="./docs/dashboard.png" width="49%" /> <img src="./docs/billing.png" width="49%" />
-->

<img src="./assets/divider.svg" width="100%" alt="" />

## ✨ Everything in one place

<div align="center">
  <img src="./assets/features.svg" alt="BMS modules: Dashboard, Products, Inventory, Billing/POS, Sales Returns, Purchases, Contacts, Reports, Insights, Settings" width="100%" />
</div>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🏗️ Built with a modern stack

<div align="center">
  <img src="./assets/stack.svg" alt="React 19, TypeScript, Vite, Tailwind CSS, React Router, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, Playwright, Pytest" width="100%" />
  <br/><br/>
  <img src="./assets/flow.svg" alt="Architecture: React to FastAPI over REST, FastAPI to PostgreSQL, Alembic migrations" width="100%" />
</div>

<details>
<summary><b>📁 Project structure</b></summary>

```text
BMS
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── ...
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── api/routes/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   └── ...
│   ├── alembic/
│   ├── tests/
│   └── requirements.txt
├── DEPLOYMENT.md
├── render.yaml
└── README.md
```

</details>

<img src="./assets/divider.svg" width="100%" alt="" />

## ⚡ Quick start

**Needs:** Python 3.12+ · Node.js 20+ · npm · PostgreSQL 15+

```bash
# 1. Clone
git clone https://github.com/deepakrajjs-29/Billing-Software.git
cd Billing-Software
```

```sql
-- 2. Create the databases
CREATE DATABASE billingg;
CREATE DATABASE billingg_test;
```

```bash
# 3. Backend
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env               # then set your PostgreSQL details
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

```bash
# 4. Frontend (new terminal)
cd frontend
npm install
cp .env.example .env               # then set the backend API URL
npm run dev -- --port 5173
```

| Service | URL |
| :--- | :--- |
| 🖥️ App | http://localhost:5173 |
| ⚙️ API | http://localhost:8000 |
| 📘 API docs | http://localhost:8000/api/docs |

<details>
<summary><b>🧪 Run the tests</b></summary>

```bash
# Backend (uses the isolated billingg_test database)
cd backend && pytest -v

# Frontend checks
cd frontend && npm run lint && npm run build
```

> [!WARNING]
> Never point the test suite at your development or production database.

</details>

<img src="./assets/divider.svg" width="100%" alt="" />

## 🔐 Security & important limitations

> [!CAUTION]
> Please read this before using or deploying BMS.

| Area | Current status |
| :--- | :--- |
| 🔑 Authentication | No user authentication, password management, sessions or role-based access control. |
| 🏷️ Operator names | Display labels only, not verified identities. |
| 🌐 Public deployment | Do **not** expose it for real business operations without adding authentication and access control. |
| 💱 Currency | INR (₹) formatting. |
| 📉 Profit reports | Management estimates from historical weighted-average purchase costs (fallback: product purchase price). Not audited FIFO/LIFO accounting. |
| 💳 Payments | UPI, card and bank-transfer entries are recorded without live gateway verification. |

Use demo data on the public live demo. Do not enter confidential or real customer or business information.

<img src="./assets/divider.svg" width="100%" alt="" />

## 🤝 Contribute

BMS is shared so people can learn from it, adapt it and improve it. Bug reports, feature ideas, UI polish, new workflows, tests and docs are all welcome.

```bash
git checkout -b feature/your-feature-name
git add .
git commit -m "Add: your feature description"
git push origin feature/your-feature-name
```

**Fork → branch → change → test locally → open a pull request with a clear description.**

### 👥 Contributors

| Contributor | Role | GitHub | Contact |
| :--- | :--- | :--- | :--- |
| **Deepak Raj J.S** | Creator & Lead Maintainer | [@deepakrajjs-29](https://github.com/deepakrajjs-29) | [deepakrajjs2909@gmail.com](mailto:deepakrajjs2909@gmail.com) |

<a href="https://github.com/deepakrajjs-29/Billing-Software/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=deepakrajjs-29/Billing-Software" alt="Contributors" />
</a>

## 💭 Why I built BMS

I wanted real-world experience building a complete full-stack application: frontend and backend architecture, REST APIs, relational database design, transactional inventory and billing logic, migrations, testing, debugging and deployment. This project took me from theory to shipping, and now I'm sharing it so others can explore, learn, customise and contribute.

<img src="./assets/divider.svg" width="100%" alt="" />

## 🔗 Links

[**GitHub**](https://github.com/deepakrajjs-29/Billing-Software) · [**Live app**](https://billingg-web.onrender.com) · [**Backend API**](https://billingg-api.onrender.com) · [**API docs**](https://billingg-api.onrender.com/api/docs)

## 📄 License

A license file has not yet been specified in this repository. Please check the repository for its license before redistributing or using the project in ways that require explicit licensing permission.

<div align="center">

<br/>

## ⭐ If BMS helps you, star it

A star helps other founders and developers find the project.

<a href="https://star-history.com/#deepakrajjs-29/Billing-Software&Date">
  <img src="https://api.star-history.com/svg?repos=deepakrajjs-29/Billing-Software&type=Date&theme=dark" alt="Star history" width="600" />
</a>

<br/><br/>

**Built to learn. Open to everyone. Shared to contribute.** 🚀

<img src="./assets/divider.svg" width="100%" alt="" />

</div>
