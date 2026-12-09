/// <reference lib="dom" />
import fs from "fs";
import path from "path";
import { chromium, Page } from "playwright";

const FRONTEND_URL = process.env.E2E_URL || "http://localhost:5173";
const SCREENSHOT_DIR = path.resolve(__dirname, "..", "docs", "screenshots");

interface ConsoleIssue {
  route: string;
  kind: "console.error" | "pageerror";
  text: string;
}

async function waitForIdle(page: Page, ms = 700) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(ms);
}

async function saveShot(page: Page, filename: string, fullPage = false) {
  const outPath = path.join(SCREENSHOT_DIR, filename);
  await page.screenshot({ path: outPath, fullPage });
  console.log(`   📸 Saved ${path.relative(process.cwd(), outPath)}`);
}

async function switchLocalRole(page: Page, roleLabel: string) {
  await page.goto(`${FRONTEND_URL}/connect`, { waitUntil: "domcontentloaded" });
  await waitForIdle(page, 900);
  const roleBtn = page
    .locator("button")
    .filter({ hasText: new RegExp(`^${roleLabel}`, "i") })
    .first();
  await roleBtn.waitFor({ state: "visible", timeout: 15000 });
  await roleBtn.click();
  await waitForIdle(page, 1200);
}

async function closeTxModalIfOpen(page: Page) {
  const doneBtn = page.getByRole("button", { name: /^Done$/i });
  await doneBtn.waitFor({ state: "visible", timeout: 30000 });
  await doneBtn.click();
  await page.waitForTimeout(400);
}

async function main() {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

  const issues: ConsoleIssue[] = [];
  let currentRoute = "/";

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      // Ignore expected 404 when intentionally verifying non-existent Counterfeit Batch #999999
      if (text.includes("status of 404") && currentRoute.includes("/verify")) {
        return;
      }
      issues.push({ route: currentRoute, kind: "console.error", text });
    }
  });
  page.on("pageerror", (err) => {
    issues.push({ route: currentRoute, kind: "pageerror", text: err.message });
  });

  try {
    console.log(`\n🧪 Starting PharmaChain Playwright E2E Suite against ${FRONTEND_URL}\n`);

    // 1. Landing Light & Dark Mode
    currentRoute = "/";
    console.log("1️⃣  Landing Page (Light & Dark Mode)...");
    await page.goto(`${FRONTEND_URL}/`, { waitUntil: "domcontentloaded" });
    await page.getByText("Tamper-Proof Provenance").waitFor({ state: "visible", timeout: 15000 });
    await page.getByText("IPFS DEV MODE ACTIVE").waitFor({ state: "visible", timeout: 10000 });
    await waitForIdle(page, 1000);
    await saveShot(page, "01-landing-light.png", true);

    await page.getByRole("button", { name: "Toggle color theme" }).click();
    await page.waitForTimeout(400);
    const hasDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
    if (!hasDark) throw new Error("Dark mode toggle did not apply .dark class");
    await saveShot(page, "02-landing-dark.png", false);

    // Toggle back to light
    await page.getByRole("button", { name: "Toggle color theme" }).click();
    await page.waitForTimeout(300);

    // 2. RoleGuard (/admin disconnected)
    currentRoute = "/admin (disconnected RoleGuard)";
    console.log("2️⃣  RoleGuard on /admin while disconnected...");
    await page.goto(`${FRONTEND_URL}/admin`, { waitUntil: "domcontentloaded" });
    await page.getByText("Wallet Connection Required").waitFor({ state: "visible", timeout: 10000 });
    await waitForIdle(page, 500);
    await saveShot(page, "03-role-guard-admin.png");

    // 3. Connect Wallet — MetaMask-missing & Wrong-network warning
    currentRoute = "/connect";
    console.log("3️⃣  Connect Wallet (MetaMask-missing & Wrong-network warning)...");
    await page.goto(`${FRONTEND_URL}/connect`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await page.getByRole("button", { name: "Connect MetaMask" }).click();
    await page.getByText(/MetaMask was not detected/i).first().waitFor({ state: "visible", timeout: 10000 });
    await page.waitForTimeout(400);
    await saveShot(page, "04-connect-metamask-missing.png");

    // Inject minimal EIP-1193 stub on wrong chain (0x1 Mainnet vs expected 31337)
    await page.evaluate(() => {
      (window as any).ethereum = {
        request: async ({ method }: { method: string }) => {
          if (method === "eth_requestAccounts" || method === "eth_accounts") {
            return ["0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"];
          }
          if (method === "eth_chainId") return "0x1";
          if (method === "net_version") return "1";
          return null;
        },
        on: () => {},
        removeAllListeners: () => {},
      };
    });
    await page.getByRole("button", { name: "Connect MetaMask" }).click();
    await page.getByText(/Wrong network detected/i).waitFor({ state: "visible", timeout: 10000 });
    await page.waitForTimeout(400);
    await saveShot(page, "05-connect-wrong-network.png");

    // Cleanly disconnect and remove mock
    await page.getByRole("button", { name: "Disconnect wallet" }).click();
    await page.evaluate(() => {
      delete (window as any).ethereum;
    });
    await page.waitForTimeout(300);

    // 4. Verify Medicine — Batch #1 Authentic + Merkle Unit Check (zero wallet)
    currentRoute = "/verify (Batch #1)";
    console.log("4️⃣  Verify Medicine (Batch #1 Authentic + Merkle Unit Check)...");
    await page.goto(`${FRONTEND_URL}/verify`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 600);
    await page.getByRole("button", { name: /Batch #1 \(Insulin\)/i }).click();
    await page.getByText("AUTHENTIC MEDICINE").waitFor({ state: "visible", timeout: 15000 });
    await page.getByText(/Valid Merkle Leaf/i).waitFor({ state: "visible", timeout: 10000 });
    await waitForIdle(page, 1200);
    await saveShot(page, "06-verify-batch1-authentic.png", true);

    // 5. Verify Medicine — Counterfeit Batch #999999
    currentRoute = "/verify (Batch #999999)";
    console.log("5️⃣  Verify Medicine (Counterfeit #999999)...");
    await page.getByRole("button", { name: /Counterfeit #999999/i }).click();
    await page.getByText("SUSPICIOUS / UNVERIFIED").waitFor({ state: "visible", timeout: 15000 });
    await waitForIdle(page, 600);
    await saveShot(page, "07-verify-batch999999-counterfeit.png");

    // 6. Mobile Viewport (390x844) — Landing & Verify
    console.log("6️⃣  Mobile Viewport (390x844) Landing & Verify...");
    await page.setViewportSize({ width: 390, height: 844 });
    currentRoute = "/ (mobile 390px)";
    await page.goto(`${FRONTEND_URL}/`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    const landingOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 4,
    );
    if (landingOverflow) {
      throw new Error("Horizontal overflow detected on mobile Landing (390px)");
    }
    await saveShot(page, "08-mobile-landing.png");

    currentRoute = "/verify (mobile 390px)";
    await page.goto(`${FRONTEND_URL}/verify?batchId=1&serial=PHC-B0001-U00001`, {
      waitUntil: "domcontentloaded",
    });
    await page.getByText("AUTHENTIC MEDICINE").waitFor({ state: "visible", timeout: 15000 });
    await waitForIdle(page, 1000);
    await saveShot(page, "09-mobile-verify.png");

    // Restore desktop viewport
    await page.setViewportSize({ width: 1440, height: 900 });

    // 7. Admin / Regulator Role Workflow
    console.log("7️⃣  Admin / Regulator Portal (5 pages + real on-chain participant approval)...");
    await switchLocalRole(page, "Admin");
    currentRoute = "/admin";
    await page.getByText("Regulatory Oversight Dashboard").waitFor({ state: "visible", timeout: 15000 });
    await waitForIdle(page, 1000);
    await saveShot(page, "10-admin-overview.png");

    currentRoute = "/admin/participants";
    await page.goto(`${FRONTEND_URL}/admin/participants`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 900);
    const approveBtn = page.getByRole("button", { name: /^Approve$/i }).first();
    if (await approveBtn.isVisible().catch(() => false)) {
      await approveBtn.click();
      await closeTxModalIfOpen(page);
      await waitForIdle(page, 800);
    }
    await saveShot(page, "11-admin-participants.png");

    currentRoute = "/admin/batches";
    await page.goto(`${FRONTEND_URL}/admin/batches`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    const inspectBtn = page.getByRole("button", { name: /^Inspect$/i }).first();
    if (await inspectBtn.isVisible().catch(() => false)) {
      await inspectBtn.click();
      await page.getByRole("button", { name: "Close details drawer" }).waitFor({
        state: "visible",
        timeout: 8000,
      });
      await page.waitForTimeout(300);
    }
    await saveShot(page, "12-admin-batches.png");
    const closeDrawerBtn = page.getByRole("button", { name: "Close details drawer" });
    if (await closeDrawerBtn.isVisible().catch(() => false)) {
      await closeDrawerBtn.click();
    }

    currentRoute = "/admin/alerts";
    await page.goto(`${FRONTEND_URL}/admin/alerts`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await saveShot(page, "13-admin-alerts.png");

    currentRoute = "/admin/audit";
    await page.goto(`${FRONTEND_URL}/admin/audit`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await saveShot(page, "14-admin-audit.png");

    // 8. Manufacturer Role Workflow
    console.log("8️⃣  Manufacturer Portal (4 pages + 3-step IPFS/Merkle batch mint)...");
    await switchLocalRole(page, "Manufacturer");
    currentRoute = "/manufacturer";
    await page.getByText("Manufactured Batches").waitFor({ state: "visible", timeout: 15000 });
    await waitForIdle(page, 800);
    await saveShot(page, "15-manufacturer-batches.png");

    currentRoute = "/manufacturer/drugs";
    await page.goto(`${FRONTEND_URL}/manufacturer/drugs`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await saveShot(page, "16-manufacturer-drugs.png");

    currentRoute = "/manufacturer/create-batch";
    await page.goto(`${FRONTEND_URL}/manufacturer/create-batch`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await page.getByRole("button", { name: /Continue to Certificate Upload/i }).click();
    await page.getByRole("button", { name: /Generate & Pin GMP CoA JSON/i }).click();
    await page.getByText(/Pinned:/i).waitFor({ state: "visible", timeout: 15000 });
    await page.getByRole("button", { name: /Build Merkle Tree & Review/i }).click();
    await page.getByText(/Computed Units Merkle Root/i).waitFor({ state: "visible", timeout: 10000 });
    await page.getByRole("button", { name: /Confirm & Mint ERC-721 Batch/i }).click();
    await closeTxModalIfOpen(page);
    await waitForIdle(page, 900);
    await saveShot(page, "17-manufacturer-create-batch.png");

    currentRoute = "/manufacturer/analytics";
    await page.goto(`${FRONTEND_URL}/manufacturer/analytics`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 900);
    await saveShot(page, "18-manufacturer-analytics.png");

    // 9. Distributor & Wholesaler Logistics Workflow
    console.log("9️⃣  Distributor / Wholesaler Portal (4 pages + real IoT telemetry tx)...");
    await switchLocalRole(page, "Distributor");
    currentRoute = "/logistics";
    await page.getByRole("heading", { name: "Incoming Shipments" }).waitFor({
      state: "visible",
      timeout: 15000,
    });
    await waitForIdle(page, 800);
    await saveShot(page, "19-logistics-incoming.png");

    currentRoute = "/logistics/inventory";
    await page.goto(`${FRONTEND_URL}/logistics/inventory`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await saveShot(page, "20-logistics-inventory.png");

    currentRoute = "/logistics/tracking";
    await page.goto(`${FRONTEND_URL}/logistics/tracking?batchId=2`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 1000);
    await page.getByRole("button", { name: /Simulate IoT Compliant Ping/i }).click();
    await page.getByText(/IoT Telemetry Anchored/i).first().waitFor({ state: "visible", timeout: 20000 });
    await waitForIdle(page, 900);
    await saveShot(page, "21-logistics-tracking.png");

    currentRoute = "/logistics/transfers";
    await page.goto(`${FRONTEND_URL}/logistics/transfers`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await saveShot(page, "22-logistics-transfers.png");

    // 10. Pharmacy / Hospital Workflow
    console.log("🔟 Pharmacy Portal (3 pages + real Merkle unit dispense tx)...");
    await switchLocalRole(page, "Pharmacy");
    currentRoute = "/pharmacy";
    await page.getByRole("heading", { name: /Receive & Verify Pharmacy Stock/i }).waitFor({
      state: "visible",
      timeout: 15000,
    });
    await waitForIdle(page, 800);
    await saveShot(page, "23-pharmacy-receive.png");

    currentRoute = "/pharmacy/inventory";
    await page.goto(`${FRONTEND_URL}/pharmacy/inventory`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 900);
    const dispenseBtn = page.getByRole("button", { name: /Dispense Units/i }).first();
    if (await dispenseBtn.isVisible().catch(() => false)) {
      await dispenseBtn.click();
      await page.getByRole("heading", { name: /Dispense Verified Units/i }).waitFor({
        state: "visible",
        timeout: 10000,
      });
      await waitForIdle(page, 800);
      const sealedUnit = page.locator("button:not([disabled])").filter({ hasText: "Sealed" }).first();
      if (await sealedUnit.isVisible().catch(() => false)) {
        await sealedUnit.click();
        await page.getByRole("button", { name: /Dispense 1 On-Chain/i }).click();
        await closeTxModalIfOpen(page);
        await waitForIdle(page, 900);
      }
    }
    await saveShot(page, "24-pharmacy-inventory-dispense.png");

    currentRoute = "/pharmacy/recalls";
    await page.goto(`${FRONTEND_URL}/pharmacy/recalls`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await saveShot(page, "25-pharmacy-recalls.png");

    // 11. Shared Pages (Batch Details, Notifications, Settings)
    console.log("1️⃣1️⃣ Shared Pages (Batch Details, Notifications, Settings)...");
    currentRoute = "/batches/1";
    await page.goto(`${FRONTEND_URL}/batches/1`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: /Immutable Lifecycle History/i }).waitFor({
      state: "visible",
      timeout: 15000,
    });
    await waitForIdle(page, 1000);
    await saveShot(page, "26-batch-details.png", true);

    currentRoute = "/notifications";
    await page.goto(`${FRONTEND_URL}/notifications`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await saveShot(page, "27-notifications.png");

    currentRoute = "/settings";
    await page.goto(`${FRONTEND_URL}/settings`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await saveShot(page, "28-settings.png");

    // 12. Live Demo Studio (/demo) — Full Journey + Breach + Recall
    currentRoute = "/demo";
    console.log("1️⃣2️⃣ Live Demo Studio (/demo — Full Journey, Breach, Recall)...");
    await page.goto(`${FRONTEND_URL}/demo`, { waitUntil: "domcontentloaded" });
    await waitForIdle(page, 800);
    await page.getByRole("button", { name: /Run Full Journey/i }).click();
    await page.getByText(/Step 6: Merkle-Verified Patient Dispensing/i).first().waitFor({
      state: "visible",
      timeout: 45000,
    });
    await waitForIdle(page, 800);
    await saveShot(page, "29-demo-full-journey.png", true);

    await page.getByRole("button", { name: /Trigger Real 15\.4°C Breach/i }).click();
    await page.getByText(/Temperature Excursion \(15\.4°C\) Auto-Flagged/i).first().waitFor({
      state: "visible",
      timeout: 30000,
    });
    await waitForIdle(page, 600);
    await saveShot(page, "30-demo-breach.png");

    await page.getByRole("button", { name: /Execute On-Chain Recall/i }).click();
    await page.getByText(/Stakeholder Recall Acknowledgement/i).first().waitFor({
      state: "visible",
      timeout: 30000,
    });
    await waitForIdle(page, 600);
    await saveShot(page, "31-demo-recall.png");

    console.log("\n=========================================================");
    if (issues.length > 0) {
      console.error(`❌ E2E FAILED: Detected ${issues.length} browser console/page error(s):`);
      for (const issue of issues) {
        console.error(`   [${issue.route}] (${issue.kind}) ${issue.text}`);
      }
      process.exitCode = 1;
    } else {
      console.log("✅ ALL 23 ROUTES, ROLE WORKFLOWS, AND /DEMO SCENARIOS PASSED WITH ZERO CONSOLE ERRORS!");
      console.log(`   Saved 31 screenshots into docs/screenshots/`);
    }
    console.log("=========================================================\n");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("❌ Playwright E2E crashed:", err);
  process.exit(1);
});
