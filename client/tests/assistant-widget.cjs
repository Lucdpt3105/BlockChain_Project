const { chromium } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.route('**/api/assistant/status', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"available":false}' }));
    await page.goto('http://127.0.0.1:3000');
    await page.getByRole('button', { name: 'Mở trợ lý' }).click();
    await page.getByRole('status').getByText('AI trên máy chủ local đang tắt', { exact: false }).waitFor();
    if (await page.getByRole('button', { name: 'Gửi câu hỏi' }).isEnabled()) throw new Error('Send button must be disabled while AI is offline');
    console.log('Assistant offline UI: OK');

    const ready = await browser.newPage();
    await ready.route('**/api/assistant/status', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"available":true}' }));
    await ready.route('**/api/assistant/chat', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"answer":"NFT là token ERC-721.","citations":[{"source":"01_overview_and_nft.md","heading":"NFT"}]}' }));
    await ready.goto('http://127.0.0.1:3000');
    await ready.getByRole('button', { name: 'Mở trợ lý' }).click();
    await ready.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' }).fill('NFT là gì?');
    await ready.getByRole('button', { name: 'Gửi câu hỏi' }).click();
    await ready.getByText('NFT là token ERC-721.').waitFor();
    await ready.getByText('01_overview_and_nft.md', { exact: false }).waitFor();
    console.log('Assistant ready UI: OK');
  } finally { await browser.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
