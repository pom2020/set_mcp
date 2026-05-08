# SET Financial MCP Server

MCP Server สำหรับดึงงบการเงินบริษัทจดทะเบียนใน SET (ตลาดหลักทรัพย์แห่งประเทศไทย) พร้อมรองรับงบรายไตรมาส

## ✨ Features

- 📊 ดึงงบการเงินจาก SETTRADE Public API
- 📅 รองรับ **งบประจำปี (YE)** และ **งบไตรมาส (Q1, Q2, Q3, 9M)**
- 🏢 รองรับทั้ง **งบเฉพาะกิจการ** และ **งบรวม**
- 📈 เปรียบเทียบ trend หลายไตรมาส
- 🚀 Deploy บน Cloudflare Workers (เร็ว, ฟรี, scale อัตโนมัติ)

## 🛠️ Tools

| Tool | Description |
|---|---|
| `get_financial_statement` | ดึงงบ 1 ประเภท (P&L / BS / CF) |
| `get_full_financial_statement` | ดึงครบทั้ง 3 งบในครั้งเดียว |
| `compare_quarterly_trend` | เปรียบเทียบหลายไตรมาส |

## 🚀 Quick Start

### 1. Fork / Clone repo นี้

```bash
git clone https://github.com/YOUR_USERNAME/set-mcp-server.git
cd set-mcp-server
npm install
```

### 2. ทดสอบใน local

```bash
npx wrangler login
npm run dev
```

เปิด http://localhost:8787/health เพื่อเช็คว่า server ทำงาน

### 3. Deploy ไปยัง Cloudflare Workers

#### วิธีที่ 1: Deploy ด้วยมือ
```bash
npm run deploy
```

#### วิธีที่ 2: Auto-deploy ผ่าน GitHub Actions (แนะนำ)

1. ไปที่ https://dash.cloudflare.com/profile/api-tokens
2. สร้าง API Token ที่มี permission `Workers Scripts:Edit`
3. ไปที่ GitHub repo → Settings → Secrets and variables → Actions
4. เพิ่ม 2 secrets:
   - `CLOUDFLARE_API_TOKEN` = token จากข้อ 2
   - `CLOUDFLARE_ACCOUNT_ID` = หาได้จาก Cloudflare dashboard
5. Push code → GitHub Actions จะ deploy ให้อัตโนมัติ

### 4. เชื่อมเข้า Claude.ai

หลัง deploy แล้วจะได้ URL เช่น:
```
https://set-mcp-server.YOUR_SUBDOMAIN.workers.dev
```

ไปที่ Claude.ai → Settings → Connectors → Add custom connector
- **Name**: SET Financial
- **URL**: `https://set-mcp-server.YOUR_SUBDOMAIN.workers.dev/sse`

## 📖 ตัวอย่างการใช้งาน

ใน Claude:

> "ดึงงบ Q1/2026 ของ SCC ให้หน่อย"

> "เปรียบเทียบกำไรของ PTT ระหว่าง Q1/2024, Q1/2025, Q1/2026"

> "ขอดูงบรวมของ SCC ปี 2024 และ 2025 พร้อมกัน"

## 🔧 Configuration

แก้ไข `wrangler.toml` เพื่อเปลี่ยน:
- ชื่อ Worker
- Compatibility date
- Environment variables (ถ้าต้องเพิ่ม)

## ⚠️ ข้อควรทราบ

- API นี้เป็น public API ของ SETTRADE — กรุณาใช้อย่างเหมาะสม (ไม่ spam)
- ข้อมูลงบไตรมาสจะมีหลังบริษัทประกาศแล้ว (ปกติ 45 วันหลังสิ้นไตรมาส)
- สำหรับการใช้งานเชิงพาณิชย์ ควรพิจารณา SETSMART API (paid)

## 📝 License

MIT

## 🙏 Credits

- Data source: [SETTRADE.com](https://www.settrade.com) (SET Public API)
- Built with: [Model Context Protocol](https://modelcontextprotocol.io/)
- Powered by: [Cloudflare Workers](https://workers.cloudflare.com/)
