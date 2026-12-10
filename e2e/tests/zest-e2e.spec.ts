import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'E2ETestPassword!2026';

async function login(page: Page) {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator('input[autocomplete="username"]')).toHaveCount(0);

  const passwordInput = page.getByTestId('login-password');
  const submitBtn = page.getByTestId('login-submit');
  await expect(submitBtn).toBeDisabled();

  await passwordInput.fill('wrong-password');
  await expect(submitBtn).toBeEnabled();
  await submitBtn.click();
  await expect(page.getByTestId('login-error')).toContainText('管理员口令错误');

  await passwordInput.fill(PASSWORD);
  await submitBtn.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('kpi-income')).toBeVisible();
}

test.describe('Zest 轻柚 full E2E verification', () => {
  test('auth, quick-add calculator, undo, offline retry, 4 themes, privacy mask, spotlight, credit card & all 9 analytics views', async ({
    page,
    isMobile,
  }) => {
    await login(page);

    // 1. 验证全部 4 套主题热切换与亮暗模式 + 小眼睛脱敏持久化
    await page.goto('/settings');
    for (const style of ['candy', 'glass', 'precision', 'bento'] as const) {
      await page.getByTestId(`theme-option-${style}`).click();
      await expect(page.locator('html')).toHaveAttribute('data-style', style);
    }

    await page.getByTestId('theme-option-candy').click();
    await page.getByTestId('colormode-dark').click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.getByTestId('privacy-toggle').click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-style', 'candy');
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.goto('/accounts');
    await expect(page.getByTestId('net-worth-value')).toContainText('••••');

    // 恢复可见金额与默认 bento 浅色
    await page.getByTestId('privacy-toggle').click();
    await page.goto('/settings');
    await page.getByTestId('theme-option-bento').click();
    await page.getByTestId('colormode-light').click();

    // 2. 信用卡一键还款唤起转账面板
    await page.goto('/accounts');
    await page.getByRole('button', { name: '一键还款' }).first().click();
    const repayPanel = page.getByTestId('quick-add-panel');
    await expect(repayPanel).toBeVisible();
    await page.getByRole('button', { name: '关闭面板' }).click();
    await expect(repayPanel).toBeHidden();

    // 3. 极速记一笔 + 四则计算器 (18.5+6 -> = 24.5 -> 弱网保留草稿一键重试 -> 5秒 Undo 撤回)
    await page.goto('/');
    await expect(page.getByTestId('kpi-income')).toBeVisible();
    if (isMobile) {
      await page.getByTestId('mobile-quick-add-btn').click();
    } else {
      // 点击主区域确保页面焦点后再触发快捷键 N
      await page.locator('h1').click();
      await page.keyboard.press('n');
    }
    const panel = page.getByTestId('quick-add-panel');
    await expect(panel).toBeVisible();

    await page.getByTestId('cat-btn-cat_exp_food').click();
    await page.getByTestId('cat-child-cat_exp_food_coffee').click();

    for (const ch of ['1', '8', '.', '5', '+', '6']) {
      await panel.getByRole('button', { name: ch, exact: true }).click();
    }
    await expect(page.getByTestId('quick-add-submit')).toContainText('=');
    await page.getByTestId('quick-add-submit').click();
    await expect(page.getByTestId('quick-add-amount-display')).toContainText('24.5');
    await expect(page.getByTestId('quick-add-submit')).toContainText('记一笔');

    // 弱网断网模拟：拦截 POST /api/v1/transactions 一次失败，验证草稿保留 + 一键重试
    let shouldFail = true;
    await page.route('**/api/v1/transactions', async (route) => {
      if (route.request().method() === 'POST' && shouldFail) {
        shouldFail = false;
        await route.abort('failed');
        return;
      }
      await route.continue();
    });

    await page.getByTestId('quick-add-submit').click();
    await expect(page.getByTestId('quick-add-error')).toBeVisible();
    await expect(page.getByTestId('quick-add-amount-display')).toContainText('24.5');

    // 点击重试提交成功 -> 弹出 5 秒 Undo 轻提示
    await page.getByTestId('quick-add-retry').click();
    await expect(panel).toBeHidden();
    await page.unroute('**/api/v1/transactions');

    const undoBtn = page.getByRole('button', { name: '撤回' });
    await expect(undoBtn).toBeVisible();
    await undoBtn.click();
    await expect(page.getByText('已撤回该笔记录')).toBeVisible();

    // 4. 验证待确认周期账单核对入账
    await page.goto('/budgets');
    await page.getByRole('button', { name: /周期记账/ }).click();
    await expect(page.getByTestId('pending-recurring-item').first()).toBeVisible();
    await page.getByRole('button', { name: '核对入账' }).first().click();
    await page.getByRole('button', { name: '确认入账' }).click();

    // 5. 验证全部 9 大统计视图（含 ECharts 画布非零宽高 + 原生月历点击单日联动明细）
    await page.goto('/analytics');
    await expect(page.getByTestId('chart-01-breakdown')).toBeVisible();
    await expect(page.getByTestId('chart-06-sankey')).toBeVisible();
    const firstCanvas = page.locator('canvas').first();
    await expect(firstCanvas).toBeVisible();
    const box = await firstCanvas.boundingBox();
    expect((box?.width ?? 0) > 100 && (box?.height ?? 0) > 100).toBe(true);

    await page.getByTestId('analytics-tab-trends').click();
    await expect(page.getByTestId('chart-02-trend')).toBeVisible();
    await expect(page.getByTestId('chart-07-pace')).toBeVisible();
    await expect(page.getByTestId('chart-03-calendar')).toBeVisible();
    await expect(page.getByTestId('chart-05-heatmap')).toBeVisible();
    await expect(page.getByTestId('calendar-grid')).toBeVisible();

    // 点击本月 01 日检查月历单日联动流水展示
    const firstDayCell = page.locator('[data-testid^="calendar-day-"]').first();
    await firstDayCell.click();
    await expect(page.getByTestId('calendar-day-detail')).toContainText('本月工资');

    await page.getByTestId('analytics-tab-assets').click();
    await expect(page.getByTestId('chart-04-networth')).toBeVisible();
    await expect(page.getByTestId('chart-08-treemap')).toBeVisible();
    await expect(page.getByTestId('chart-11-tags-top')).toBeVisible();

    // 6. 桌面端 Spotlight 全局检索 (Ctrl+K / Meta+K)
    if (!isMobile) {
      await page.keyboard.press('ControlOrMeta+k');
      const spotlightInput = page.getByTestId('spotlight-input');
      await expect(spotlightInput).toBeVisible();
      await spotlightInput.fill('百货');
      await expect(page.getByText('百货消费')).toBeVisible();
    }
  });
});
