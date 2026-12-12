# TEST_PLAN｜檢查策略
依現有 Playwright，tests/e2e 同時覆蓋 dev 和 production preview，含純 domain 測試。現階段不新增 Vitest：先沿用現有 runner，規則擴大後再評估拆 tests/unit。CI: npm ci → npm run lint（自訂 TypeScript AST 架構/語法檢查，非完整 ESLint）→ npm run typecheck → 安裝 Chromium → npm test（build+E2E）。build 自帶 typecheck。實際紀錄及人工步驟見 TEST_CHECKLIST/HANDOFF；本次未宣稱新測試通過。失敗不得 Merge，修正後重跑。公開部署須另經授權。
