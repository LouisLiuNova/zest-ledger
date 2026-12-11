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

function getCurrentYmShanghai(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '12';
  return `${y}-${m}`;
}

test.describe('Zest 轻柚 full E2E verification', () => {
  test('home 4 layouts & period cards, settings 5-tab/tags trash, K1 AC, date-range presets, accounts & analytics views', async ({
    page,
    isMobile,
  }) => {
    test.setTimeout(90_000);
    await login(page);

    // 0. 首页默认 A (Bento) 四维卡片与无重型燃尽曲线校验
    await expect(page.getByTestId('home-layout-view-bento')).toBeVisible();
    await expect(page.getByTestId('chart-07-pace')).toHaveCount(0);
    for (const pid of ['today', 'week', 'month', 'year'] as const) {
      await expect(page.getByTestId(`home-period-${pid}`)).toBeVisible();
    }

    // 点击「本月」卡片：桌面端展开内联明细，移动端打开 Bottom Sheet
    await page.getByTestId('home-period-month').click();
    if (isMobile) {
      const sheet = page.getByTestId('home-period-detail-sheet');
      await expect(sheet).toBeVisible();
      await expect(sheet).toContainText('本月工资');
      await page.getByRole('button', { name: '关闭详情抽屉' }).click();
      await expect(sheet).toBeHidden();
    } else {
      const inline = page.getByTestId('home-period-detail-inline');
      await expect(inline).toBeVisible();
      await expect(inline).toContainText('本月工资');
      await page.getByRole('button', { name: '收起详情' }).click();
      await expect(inline).toBeHidden();
    }

    // 1. 设置外观页：4 套主题 × 6 套专属配色 + 3 态亮暗控制 + 4 套图标包 + 4 套首页布局切换 + 脱敏持久化
    await page.goto('/settings');
    const brandMark = page.locator('[data-brand-mark]:visible').first();
    for (const style of ['candy', 'glass', 'precision', 'bento'] as const) {
      await page.getByTestId(`theme-option-${style}`).click();
      await expect(page.locator('html')).toHaveAttribute('data-style', style);
      await expect(page.locator('[data-testid^="palette-option-"]')).toHaveCount(6);
      await expect(brandMark).toHaveAttribute('data-logo-style', style);
      await expect(brandMark.locator('svg circle')).toHaveCount(0);
      if (style === 'precision') {
        await expect(brandMark.locator('svg polygon')).toHaveCount(1);
        await expect(brandMark.locator('svg path')).toHaveCount(0);
      } else {
        await expect(brandMark.locator('svg path')).toHaveCount(1);
        await expect(brandMark.locator('svg polygon')).toHaveCount(0);
      }
      const logoBgImage = await brandMark.evaluate((el) => getComputedStyle(el).backgroundImage);
      if (style === 'candy' || style === 'precision') {
        expect(logoBgImage).toBe('none');
      } else {
        expect(logoBgImage).toContain('gradient');
      }
      const faviconHref = await page.locator('link[rel="icon"]').getAttribute('href');
      expect(faviconHref).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
      const decodedFavicon = decodeURIComponent(
        (faviconHref ?? '').replace(/^data:image\/svg\+xml;charset=utf-8,/, ''),
      );
      expect(decodedFavicon).not.toContain('<circle');
    }

    const bentoDefaultLogoBg = await brandMark.evaluate(
      (el) => getComputedStyle(el).backgroundImage,
    );
    await page.getByTestId('palette-option-matcha').click();
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'matcha');
    const bentoMatchaLogoBg = await brandMark.evaluate(
      (el) => getComputedStyle(el).backgroundImage,
    );
    expect(bentoMatchaLogoBg).not.toBe(bentoDefaultLogoBg);
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
      'href',
      /^data:image\/svg\+xml;charset=utf-8,/,
    );
    await page.getByTestId('palette-option-default').click();

    // 校验 PWA Manifest 图标拆分与静态图标资源可达
    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      icons?: Array<{ src?: string; sizes?: string; purpose?: string }>;
    };
    expect(manifest.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: '/icon-192.png', sizes: '192x192', purpose: 'any' }),
        expect.objectContaining({ src: '/icon-512.png', sizes: '512x512', purpose: 'any' }),
        expect.objectContaining({
          src: '/icon-maskable-512.png',
          sizes: '512x512',
          purpose: 'maskable',
        }),
      ]),
    );
    for (const iconPath of [
      '/favicon.svg',
      '/favicon-32.png',
      '/apple-touch-icon.png',
      '/icon-192.png',
      '/icon-512.png',
      '/icon-maskable-512.png',
    ]) {
      const res = await page.request.get(iconPath);
      expect(res.status()).toBe(200);
    }

    await page.getByTestId('theme-option-candy').click();
    await page.getByTestId('palette-option-vapor_95').click();
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'vapor_95');
    await page.getByTestId('colormode-dark').click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.getByTestId('icon-pack-solar').click();
    await page.getByTestId('privacy-toggle').click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-style', 'candy');
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'vapor_95');
    await expect(page.locator('html')).toHaveClass(/dark/);

    // 校验切换到 glass 与专属 Liquid Glass 配色，再切回 candy 自动恢复记忆配色
    await page.getByTestId('theme-option-glass').click();
    await page.getByTestId('palette-option-glacier').click();
    await expect(page.locator('html')).toHaveAttribute('data-style', 'glass');
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'glacier');
    await page.getByTestId('theme-option-candy').click();
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'vapor_95');

    // 校验其他 3 套首页布局（C / E / F）可切换并在首页渲染
    await page.getByTestId('home-layout-split').click();
    await page.goto('/');
    await expect(page.getByTestId('home-layout-view-split')).toBeVisible();
    await expect(page.getByTestId('kpi-income')).toBeVisible();

    await page.goto('/settings');
    await page.getByTestId('home-layout-zen').click();
    await page.goto('/');
    await expect(page.getByTestId('home-layout-view-zen')).toBeVisible();

    await page.goto('/settings');
    await page.getByTestId('home-layout-command').click();
    await page.goto('/');
    await expect(page.getByTestId('home-layout-view-command')).toBeVisible();

    // 恢复默认 A (bento + default)、lucide、浅色、取消脱敏
    await page.goto('/accounts');
    await expect(page.getByTestId('net-worth-value')).toContainText('••••');
    await expect(page.locator('canvas')).toHaveCount(0);

    await page.getByTestId('privacy-toggle').click();
    await page.goto('/settings');
    await page.getByTestId('home-layout-bento').click();
    await page.getByTestId('icon-pack-lucide').click();
    await page.getByTestId('theme-option-bento').click();
    await page.getByTestId('palette-option-default').click();
    await page.getByTestId('colormode-light').click();

    // 1b. 设置标签管理：软删除后解绑并进入回收站，再从回收站恢复原关联
    await page.getByTestId('settings-tab-tags').click();
    const tagCard = page.getByTestId('tag-card-tag_e2e');
    await expect(tagCard).toBeVisible();
    await expect(tagCard).toContainText('已关联 1 笔流水');
    await tagCard.getByRole('button', { name: '删除标签' }).click();
    await page.getByTestId('tag-confirm-delete').click();
    await expect(page.getByTestId('tag-card-tag_e2e')).toHaveCount(0);

    await page.getByTestId('tag-trash-toggle').click();
    await page.getByRole('button', { name: '恢复', exact: true }).first().click();
    await expect(page.getByTestId('tag-card-tag_e2e')).toBeVisible();
    await expect(page.getByTestId('tag-card-tag_e2e')).toContainText('已关联 1 笔流水');

    // 检查分类与模板 Tab 可正常打开
    await page.getByTestId('settings-tab-categories').click();
    await expect(page.getByRole('button', { name: '补全官方预设' })).toBeVisible();
    await page.getByTestId('settings-tab-templates').click();
    await expect(page.getByText('早餐咖啡')).toBeVisible();

    // 2. 账户页一键还款与流水页 Reka UI 日期区间预设（零原生 date/month input）
    await page.goto('/accounts');
    await page.getByRole('button', { name: '一键还款' }).first().click();
    const repayPanel = page.getByTestId('quick-add-panel');
    await expect(repayPanel).toBeVisible();
    await page.getByRole('button', { name: '关闭面板' }).click();
    await expect(repayPanel).toBeHidden();

    await page.goto('/transactions');
    await expect(page.locator('input[type="date"], input[type="month"]')).toHaveCount(0);
    await page.getByTestId('date-range-trigger').click();
    await page.getByTestId('date-preset-month').click();
    await expect(page.getByText('本月工资')).toBeVisible();

    // 3. 极速记一笔 + K1 计算器 (含 AC 清零 + 18.5+6=24.5 + 弱网重试 + 5秒撤回)
    await page.goto('/');
    await expect(page.getByTestId('kpi-income')).toBeVisible();
    if (isMobile) {
      await page.getByTestId('mobile-quick-add-btn').click();
    } else {
      await page.locator('h1').click();
      await page.keyboard.press('n');
    }
    const panel = page.getByTestId('quick-add-panel');
    await expect(panel).toBeVisible();

    await page.getByTestId('cat-btn-cat_exp_food').click();
    await page.getByTestId('cat-child-cat_exp_food_coffee').click();

    // 先输入数字再点击 AC 清零
    await panel.getByRole('button', { name: '9', exact: true }).click();
    await expect(page.getByTestId('quick-add-amount-display')).toContainText('9');
    await page.getByTestId('key-ac').click();
    await expect(page.getByTestId('quick-add-amount-display')).toContainText('0.00');

    for (const ch of ['1', '8', '.', '5', '+', '6']) {
      await panel.getByRole('button', { name: ch, exact: true }).click();
    }
    await expect(page.getByTestId('quick-add-submit')).toContainText('=');
    await page.getByTestId('quick-add-submit').click();
    await expect(page.getByTestId('quick-add-amount-display')).toContainText('24.5');
    await expect(page.getByTestId('quick-add-submit')).toContainText('记一笔');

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

    await page.getByTestId('quick-add-retry').click();
    await expect(panel).toBeHidden();
    await page.unroute('**/api/v1/transactions');

    const undoBtn = page.getByRole('button', { name: '撤回' });
    await expect(undoBtn).toBeVisible();
    await undoBtn.click();
    await expect(page.getByText('已撤回该笔记录')).toBeVisible();

    // 4. 验证待确认周期账单核对入账
    await page.goto('/budgets');
    await page.getByRole('radio', { name: /周期记账/ }).click();
    await expect(page.getByTestId('pending-recurring-item').first()).toBeVisible();
    await page.getByRole('button', { name: '核对入账' }).first().click();
    await page.getByRole('button', { name: '确认入账' }).click();

    // 5. 验证统计洞察全视图（vue-echarts + vue3-calendar-heatmap + reka-ui Calendar）
    await page.goto('/analytics');
    await expect(page.getByTestId('chart-01-breakdown')).toBeVisible();
    await expect(page.getByTestId('chart-06-sankey')).toBeVisible();
    const firstCanvas = page.locator('canvas').first();
    await expect(firstCanvas).toBeVisible();
    const box = await firstCanvas.boundingBox();
    expect((box?.width ?? 0) > 100 && (box?.height ?? 0) > 100).toBe(true);

    await page.getByTestId('analytics-tab-trends').click();
    await expect(page.getByTestId('chart-02-trend')).toBeVisible();
    await page.getByTestId('chart-02-trend').getByRole('radio', { name: '折线' }).click();
    await page.getByTestId('chart-02-trend').getByRole('radio', { name: '条形' }).click();

    await expect(page.getByTestId('chart-07-pace')).toBeVisible();
    await expect(page.getByTestId('chart-03-calendar')).toBeVisible();
    await expect(page.getByTestId('chart-05-heatmap')).toBeVisible();
    await expect(page.getByTestId('annual-heatmap-wrapper').locator('svg').first()).toBeVisible();
    await expect(page.getByTestId('calendar-grid')).toBeVisible();

    // 点击本月 01 日检查 reka-ui 月历单日联动流水展示
    const ym = getCurrentYmShanghai();
    await page.getByTestId(`calendar-day-${ym}-01`).click();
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
