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
  await expect(page.getByTestId('login-error')).toContainText('管理员密码错误');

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
    test.setTimeout(120_000);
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

    // 1. 设置外观页：移动端原生分组列表进入二级详情 / 桌面端双栏直达
    const openSettingsSection = async (tab: 'appearance' | 'tags' | 'categories' | 'templates') => {
      if (isMobile) {
        if (await page.getByTestId('settings-mobile-back').isVisible()) {
          await page.getByTestId('settings-mobile-back').click();
        }
        await expect(page.getByTestId('settings-mobile-index')).toBeVisible();
        await page.getByTestId(`settings-tab-${tab}`).click();
        await expect(page.getByTestId('settings-mobile-detail')).toBeVisible();
      } else {
        await page.getByTestId(`settings-tab-${tab}`).click();
      }
    };

    await page.goto('/settings');
    await openSettingsSection('appearance');
    const brandMark = page.locator('[data-brand-mark]:visible').first();
    for (const style of ['candy', 'glass', 'precision', 'bento'] as const) {
      await page.getByTestId(`theme-option-${style}`).click();
      await expect(page.locator('html')).toHaveAttribute('data-style', style);
      await expect(page.locator('[data-testid^="palette-option-"]')).toHaveCount(6);
      await expect(brandMark).toHaveAttribute('data-logo-style', style);
      await expect(brandMark.locator('svg circle')).toHaveCount(1);
      if (style === 'precision') {
        await expect(brandMark.locator('svg polygon')).toHaveCount(1);
        await expect(brandMark.locator('svg path')).toHaveCount(1);
      } else {
        await expect(brandMark.locator('svg path')).toHaveCount(2);
        await expect(brandMark.locator('svg polygon')).toHaveCount(0);
      }
      const logoBgImage = await brandMark.evaluate((el) => getComputedStyle(el).backgroundImage);
      expect(logoBgImage).toContain('gradient');
      const faviconHref = await page.locator('link[rel="icon"]').getAttribute('href');
      expect(faviconHref).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
      const decodedFavicon = decodeURIComponent(
        (faviconHref ?? '').replace(/^data:image\/svg\+xml;charset=utf-8,/, ''),
      );
      expect(decodedFavicon.split('<circle').length - 1).toBe(1);
      expect(decodedFavicon).toContain('<linearGradient');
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

    await page.goto('/settings?tab=appearance');
    await page.getByTestId('home-layout-zen').click();
    await page.goto('/');
    await expect(page.getByTestId('home-layout-view-zen')).toBeVisible();

    await page.goto('/settings?tab=appearance');
    await page.getByTestId('home-layout-command').click();
    await page.goto('/');
    await expect(page.getByTestId('home-layout-view-command')).toBeVisible();

    // 恢复默认 A (bento + default)、lucide、浅色、取消脱敏
    await page.goto('/accounts');
    await expect(page.getByTestId('net-worth-value')).toContainText('••••');
    await expect(page.locator('canvas')).toHaveCount(0);

    await page.getByTestId('privacy-toggle').click();
    await page.goto('/settings?tab=appearance');
    await page.getByTestId('home-layout-bento').click();
    await page.getByTestId('icon-pack-lucide').click();
    await page.getByTestId('theme-option-bento').click();
    await page.getByTestId('palette-option-default').click();
    await page.getByTestId('colormode-light').click();

    // 1b. 设置标签管理：软删除后解绑并进入回收站，再从回收站恢复原关联
    await openSettingsSection('tags');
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

    // 检查分类与模板分组可正常打开
    await openSettingsSection('categories');
    await expect(page.getByRole('button', { name: '补全官方预设' })).toBeVisible();
    await openSettingsSection('templates');
    await expect(page.getByText('早餐咖啡')).toBeVisible();

    // 2. 账户页：余额调整计算器键盘（支持算式、实时差额预览与非法算式行内报错） + 一键还款
    await page.goto('/accounts');
    await page.getByRole('button', { name: '余额调整' }).first().click();
    if (!isMobile) {
      const adjInput = page.getByTestId('adjust-balance-input');
      // 粘贴含货币符号与千分位逗号的字符串自动清洗
      await adjInput.fill('¥1,234.56');
      await expect(adjInput).toHaveValue('1234.56');
      // 输入除零算式显示明确行内错误文案
      await adjInput.fill('10/0');
      await adjInput.blur();
      await expect(page.getByTestId('adjust-balance-input-error')).toContainText('除数不能为 0');
      // 输入纯数字 3 位小数被严格拒绝
      await adjInput.fill('12.345');
      await adjInput.blur();
      await expect(page.getByTestId('adjust-balance-input-error')).toContainText('两位小数');
    }
    await page.getByTestId('adjust-balance-input-calc-btn').click();
    const calcSheet = page.getByTestId('amount-calculator-sheet');
    await expect(calcSheet).toBeVisible();
    await calcSheet.getByTestId('key-ac').click();
    for (const ch of ['5', '0', '0', '+', '2', '0']) {
      await calcSheet.getByRole('button', { name: ch, exact: true }).click();
    }
    await calcSheet.getByTestId('amount-keypad-confirm').click();
    await expect(calcSheet.getByTestId('amount-calculator-display')).toContainText('520');
    await calcSheet.getByTestId('amount-keypad-confirm').click();
    await expect(calcSheet).toBeHidden();
    await expect(page.getByTestId('adjust-balance-delta')).toBeVisible();
    await page.getByRole('button', { name: '取消' }).click();

    await page.getByRole('button', { name: '去还款' }).first().click();
    const repayPanel = page.getByTestId('quick-add-panel');
    await expect(repayPanel).toBeVisible();
    // 转账手续费内置数字键盘 + Esc 嵌套弹窗隔离验证
    await repayPanel.getByRole('button', { name: '+ 手续费' }).click();
    await expect(repayPanel.getByTestId('quick-add-fee-input')).toBeVisible();
    await repayPanel.getByTestId('quick-add-fee-input-calc-btn').click();
    const feeSheet = page.getByTestId('amount-calculator-sheet');
    await expect(feeSheet).toBeVisible();
    for (const ch of ['1', '.', '5', '+', '0', '.', '5']) {
      await feeSheet.getByRole('button', { name: ch, exact: true }).click();
    }
    await feeSheet.getByTestId('amount-keypad-confirm').click();
    await expect(feeSheet.getByTestId('amount-calculator-display')).toContainText('2');
    // 按 Esc 仅关闭手续费计算器弹窗，不能误关闭外层记一笔面板
    await page.keyboard.press('Escape');
    await expect(feeSheet).toBeHidden();
    await expect(repayPanel).toBeVisible();
    await page.getByRole('button', { name: '关闭面板' }).click();
    await expect(repayPanel).toBeHidden();

    // 流水页筛选栏零溢出校验 + Reka UI 日期区间预设
    await page.goto('/transactions');
    await expect(page.locator('input[type="date"], input[type="month"]')).toHaveCount(0);
    const filterBtn = isMobile
      ? page.getByRole('button', { name: '筛选', exact: true })
      : page.getByRole('button', { name: '搜索', exact: true });
    const filterBtnBox = await filterBtn.boundingBox();
    const viewportW = page.viewportSize()?.width ?? 1280;
    expect((filterBtnBox?.x ?? 0) + (filterBtnBox?.width ?? 0)).toBeLessThanOrEqual(viewportW);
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

    // 桌面物理键盘规则校验：拦截开头负号、防重复小数点、纯操作数限制 2 位小数
    if (!isMobile) {
      await page.keyboard.press('-');
      await expect(page.getByTestId('quick-add-amount-display')).toContainText('0.00');
      for (const key of ['1', '.', '.', '2', '3', '4']) {
        await page.keyboard.press(key);
      }
      await expect(page.getByTestId('quick-add-amount-display')).toContainText('1.23');
      await page.keyboard.press('Delete');
      await expect(page.getByTestId('quick-add-amount-display')).toContainText('0.00');
    }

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

    // 4. 验证预算页分类预算禁止 0 值并高亮定位 + 待确认周期账单核对入账 + 周期规则表单分类层级有序且切换收支类型自动联动
    await page.goto('/budgets');
    if (!isMobile) {
      const foodBudgetInput = page.getByTestId('cat-budget-input-cat_exp_food');
      await foodBudgetInput.fill('0');
      await foodBudgetInput.blur();
      await expect(page.getByTestId('cat-budget-input-cat_exp_food-error')).toContainText('大于 0');
      await page.getByRole('button', { name: '保存预算' }).click();
      await expect(page.getByTestId('cat-budget-input-cat_exp_food-error')).toBeVisible();
      await foodBudgetInput.fill('');
      await expect(page.getByTestId('cat-budget-input-cat_exp_food-error')).toHaveCount(0);
    }
    await page.getByRole('radio', { name: /周期记账/ }).click();
    await expect(page.getByTestId('pending-recurring-item').first()).toBeVisible();
    await page.getByRole('button', { name: '新建周期规则' }).click();
    const ruleCatTrigger = page.getByRole('combobox', { name: '分类' });
    await ruleCatTrigger.click();
    const ruleCatOptions = await page
      .getByRole('option')
      .evaluateAll((els) => els.map((el) => (el.textContent || '').trim()));
    expect(ruleCatOptions[0]).toBe('餐饮美食');
    expect(ruleCatOptions[1]).toContain('日常三餐');
    await page.keyboard.press('Escape');
    // 切换交易类型为收入后，分类自动联动切换为收入一级分类「工资薪酬」
    await page.getByRole('combobox', { name: '交易类型' }).click();
    await page.getByRole('option', { name: '收入', exact: true }).click();
    await expect(ruleCatTrigger).toContainText('工资薪酬');
    await page.getByRole('button', { name: '取消' }).click();

    await page.getByRole('button', { name: '核对入账' }).first().click();
    await page.getByRole('button', { name: '确认入账', exact: true }).click();

    // 5. 验证统计洞察单页流（热力图置顶、收支纯折线支持近一周/近一月、预算节奏置底、资产纯折线）
    await page.goto('/analytics');
    await expect(page.getByTestId('analytics-mode-month')).toContainText('本月');
    await expect(page.getByTestId('analytics-mode-year')).toContainText('本年');
    await expect(page.getByTestId('chart-05-heatmap')).toBeVisible();
    await expect(page.getByTestId('annual-heatmap-wrapper').locator('svg').first()).toBeVisible();
    // 验证热力图季度聚焦与恢复全年
    const heatmapSummary = page.getByTestId('heatmap-summary');
    const q1Btn = page.getByTestId('heatmap-quarter-q1');
    await expect(heatmapSummary).toContainText('年度消费');
    await expect(q1Btn).toHaveAttribute('aria-pressed', 'false');
    await q1Btn.click();
    await expect(q1Btn).toHaveAttribute('aria-pressed', 'true');
    await expect(heatmapSummary).toContainText('Q1 消费');
    expect(
      await page.locator('[data-testid="annual-heatmap-wrapper"] svg rect.vch__day__square.zest-day-dimmed').count(),
    ).toBeGreaterThan(200);
    await q1Btn.click();
    await expect(q1Btn).toHaveAttribute('aria-pressed', 'false');
    await expect(heatmapSummary).toContainText('年度消费');
    expect(
      await page.locator('[data-testid="annual-heatmap-wrapper"] svg rect.vch__day__square.zest-day-dimmed').count(),
    ).toBe(0);
    await expect(page.getByTestId('chart-02-trend')).toBeVisible();
    await expect(page.getByTestId('chart-01-breakdown')).toBeVisible();
    await expect(page.getByTestId('chart-11-tags-top')).toBeVisible();

    const firstCanvas = page.locator('canvas').first();
    await expect(firstCanvas).toBeVisible();
    const box = await firstCanvas.boundingBox();
    expect((box?.width ?? 0) > 100 && (box?.height ?? 0) > 100).toBe(true);

    await page.getByTestId('chart-02-trend').getByRole('radio', { name: '最近一周' }).click();
    await page.getByTestId('chart-02-trend').getByRole('radio', { name: '最近一月' }).click();

    // 下拉切换走势指标：支出（默认） -> 收入 -> 净资产（并支持切换近1年）
    const metricTrigger = page.getByRole('combobox', { name: '切换走势指标' });
    await expect(metricTrigger).toContainText('支出');
    await metricTrigger.click();
    await page.getByRole('option', { name: '收入' }).click();
    await expect(metricTrigger).toContainText('收入');
    await metricTrigger.click();
    await page.getByRole('option', { name: '净资产' }).click();
    await expect(metricTrigger).toContainText('净资产');
    await page.getByTestId('chart-02-trend').getByRole('radio', { name: '近1年' }).click();

    // 滚动到下半区校验资金流向、资产概览（不再有独立净资产走势卡）与最底部的预算消耗节奏
    const sankeyCard = page.getByTestId('chart-06-sankey');
    await sankeyCard.scrollIntoViewIfNeeded();
    await expect(sankeyCard).toBeVisible();

    const assetsSection = page.getByTestId('analytics-assets-section');
    await assetsSection.scrollIntoViewIfNeeded();
    await expect(page.getByTestId('chart-04-networth')).toHaveCount(0);
    await expect(page.getByTestId('chart-08-treemap')).toBeVisible();

    const paceCard = page.getByTestId('chart-07-pace');
    await paceCard.scrollIntoViewIfNeeded();
    await expect(paceCard).toBeVisible();

    // 从统计页快捷直达流水页月历账单并校验单日联动
    await page.getByTestId('analytics-open-calendar').scrollIntoViewIfNeeded();
    await page.getByTestId('analytics-open-calendar').click();
    await expect(page).toHaveURL(/\/transactions\?view=calendar/);
    await expect(page.getByTestId('calendar-grid')).toBeVisible();
    const ym = getCurrentYmShanghai();
    await page.getByTestId(`calendar-day-${ym}-01`).click();
    await expect(page.getByTestId('calendar-day-detail')).toContainText('本月工资');

    // 6. 桌面端 Spotlight 全局检索 (Ctrl+K / Meta+K)
    if (!isMobile) {
      await page.keyboard.press('ControlOrMeta+k');
      const spotlightInput = page.getByTestId('spotlight-input');
      await expect(spotlightInput).toBeVisible();
      await spotlightInput.fill('百货');
      await expect(page.getByText('百货消费')).toBeVisible();
      await page.keyboard.press('Escape');
    }

    // 7. 窄屏 & 分类顺序稳定性 & 一级直选防误覆写 & 编辑闭环回归
    const regNote = isMobile ? '回归拿铁移动' : '回归拿铁桌面';
    await page.goto('/');
    if (isMobile) {
      await page.getByTestId('mobile-quick-add-btn').click();
    } else {
      await page.locator('h1').click();
      await page.keyboard.press('n');
    }
    await expect(panel).toBeVisible();

    // 7.1 记录主宫格初始固定顺序，并验证：再点已选一级仅折叠不覆写子类 + 显式「通用（仅一级）」可切回一级
    const getParentGridIds = () =>
      panel
        .locator('[data-testid^="cat-btn-"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')));
    const initialGridOrder = await getParentGridIds();
    expect(initialGridOrder[0]).toBe('cat-btn-cat_exp_food');
    expect(initialGridOrder[1]).toBe('cat-btn-cat_exp_transport');

    // 上一步记过茶饮咖啡，此时应精准默认预选「餐饮美食 › 茶饮咖啡」且展开二级条
    await expect(page.getByTestId('cat-child-cat_exp_food_coffee')).toBeVisible();
    await expect(page.getByTestId('cat-child-cat_exp_food_coffee')).toHaveAttribute(
      'data-selected',
      'true',
    );

    // 再次点击当前已选的一级分类「餐饮美食」：仅收起二级条，不应将已选「茶饮咖啡」误覆写回一级
    await page.getByTestId('cat-btn-cat_exp_food').click();
    await expect(page.getByTestId('cat-child-cat_exp_food_coffee')).toBeHidden();
    await expect(page.getByTestId('quick-add-selected-category')).toContainText('茶饮咖啡');

    // 再次点击展开，点选「通用（仅一级）」应明确切回一级「餐饮美食」，再选回「茶饮咖啡」提交
    await page.getByTestId('cat-btn-cat_exp_food').click();
    await expect(page.getByTestId('cat-parent-direct-cat_exp_food')).toBeVisible();
    await page.getByTestId('cat-parent-direct-cat_exp_food').click();
    await expect(page.getByTestId('cat-parent-direct-cat_exp_food')).toHaveAttribute(
      'data-selected',
      'true',
    );
    await expect(page.getByTestId('quick-add-selected-category')).not.toContainText('茶饮咖啡');
    await page.getByTestId('cat-child-cat_exp_food_coffee').click();

    for (const ch of ['3', '3', '.', '5']) {
      await panel.getByRole('button', { name: ch, exact: true }).click();
    }
    await panel.getByPlaceholder(/添加备注/).fill(regNote);
    await page.getByTestId('quick-add-submit').click();
    await expect(panel).toBeHidden();

    // 7.2 用靠后的一级分类「人情往来」直接记一笔并撤回，验证主宫格顺序绝对稳定不跳动
    if (isMobile) {
      await page.getByTestId('mobile-quick-add-btn').click();
    } else {
      await page.keyboard.press('n');
    }
    await expect(panel).toBeVisible();
    await page.getByTestId('cat-btn-cat_exp_social').click();
    await expect(page.getByTestId('cat-parent-direct-cat_exp_social')).toHaveAttribute(
      'data-selected',
      'true',
    );
    for (const ch of ['5', '0']) {
      await panel.getByRole('button', { name: ch, exact: true }).click();
    }
    await page.getByTestId('quick-add-submit').click();
    await expect(panel).toBeHidden();
    await page.getByRole('button', { name: '撤回' }).last().click();
    await expect(page.getByText('已撤回该笔记录')).toBeVisible();

    // 再次打开记一笔面板，核对主宫格固定顺序与初始 100% 一致（人情往来未被置顶）
    if (isMobile) {
      await page.getByTestId('mobile-quick-add-btn').click();
    } else {
      await page.keyboard.press('n');
    }
    await expect(panel).toBeVisible();
    expect(await getParentGridIds()).toEqual(initialGridOrder);
    // 故意选择「交通出行」然后不保存直接关闭（复现 C3 状态残留）
    await page.getByTestId('cat-btn-cat_exp_transport').click();
    await page.getByRole('button', { name: '关闭面板' }).click();
    await expect(panel).toBeHidden();

    // 进入流水页，点击 regNote 整行进入编辑，校验父/子分类精准回显且无残留
    await page.goto('/transactions');
    const regRow = page.getByTestId('tx-row').filter({ hasText: regNote }).first();
    await expect(regRow).toBeVisible();
    await regRow.click();
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('quick-add-edit-badge')).toBeVisible();
    await expect(page.getByTestId('quick-add-selected-category')).toContainText('餐饮美食');
    await expect(page.getByTestId('quick-add-selected-category')).toContainText('茶饮咖啡');
    await expect(page.getByTestId('cat-btn-cat_exp_food')).toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('cat-btn-cat_exp_transport')).toHaveAttribute(
      'data-selected',
      'false',
    );
    await expect(page.getByTestId('cat-child-cat_exp_food_coffee')).toBeVisible();
    await expect(page.getByTestId('cat-child-cat_exp_food_coffee')).toHaveAttribute(
      'data-selected',
      'true',
    );

    // 移动端校验 390x844（展开标签/转账）与 360x740 下保存按钮始终完整在首屏内
    if (isMobile) {
      await panel.getByRole('button', { name: /标签/ }).click();
      const submitBox390 = await page.getByTestId('quick-add-submit').boundingBox();
      expect(submitBox390).not.toBeNull();
      expect(submitBox390!.y + submitBox390!.height).toBeLessThanOrEqual(844);

      await page.getByTestId('quick-type-transfer').click();
      const transferSubmitBox = await page.getByTestId('quick-add-submit').boundingBox();
      expect(transferSubmitBox).not.toBeNull();
      expect(transferSubmitBox!.y + transferSubmitBox!.height).toBeLessThanOrEqual(844);

      await page.setViewportSize({ width: 360, height: 740 });
      await page.getByTestId('quick-type-expense').click();
      await page.getByTestId('cat-btn-cat_exp_food').click();
      const submitBox360 = await page.getByTestId('quick-add-submit').boundingBox();
      expect(submitBox360).not.toBeNull();
      expect(submitBox360!.y + submitBox360!.height).toBeLessThanOrEqual(740);
      await page.setViewportSize({ width: 390, height: 844 });

      // 关掉重新打开回归拿铁进行安全删除测试
      await page.getByRole('button', { name: '关闭面板' }).click();
      await expect(panel).toBeHidden();
      await regRow.click();
      await expect(panel).toBeVisible();
    }

    // 验证安全删除二次确认与撤回
    await page.getByTestId('quick-add-delete').click();
    await expect(page.getByTestId('tx-confirm-delete')).toBeVisible();
    await page.getByTestId('tx-cancel-delete').click();
    await expect(page.getByTestId('tx-confirm-delete')).toBeHidden();
    await expect(panel).toBeVisible();

    await page.getByTestId('quick-add-delete').click();
    await page.getByTestId('tx-confirm-delete').click();
    await expect(panel).toBeHidden();
    await expect(page.getByTestId('tx-row').filter({ hasText: regNote })).toHaveCount(0);
    const undoDeleteBtn = page.getByRole('button', { name: '撤回删除' });
    await expect(undoDeleteBtn).toBeVisible();
    await undoDeleteBtn.click();
    await expect(page.getByTestId('tx-row').filter({ hasText: regNote })).toBeVisible();

    // 验证统计页分类下钻与热力图格子下钻闭环
    await page.goto('/analytics');
    await page.getByTestId('breakdown-item-cat_exp_food').click();
    await expect(page.getByTestId('breakdown-parent-tx-link')).toBeVisible();
    await page.getByTestId('breakdown-parent-tx-link').click();
    await expect(page).toHaveURL(/\/transactions.*categoryId=cat_exp_food/);
    await expect(page.getByTestId('active-filter-chips')).toBeVisible();

    await page.goto('/analytics');
    const heatmapRect = page.locator('[data-testid="annual-heatmap-wrapper"] svg rect.vch__day__square').last();
    await expect(heatmapRect).toBeVisible();
    await heatmapRect.click();
    await expect(page.getByTestId('heatmap-selected-day')).toBeVisible();
    await page.getByTestId('heatmap-view-day-tx').click();
    await expect(page).toHaveURL(/\/transactions\?startDate=\d{4}-\d{2}-\d{2}&endDate=\d{4}-\d{2}-\d{2}/);

    // 8. 分类稳定性回归：排序持久化、隐藏归档不改相对位置、级联归档、编辑态防丢失、Tab 不劫持与直达流水筛选含归档项
    const suffix = isMobile ? 'M' : 'D';
    const archParentName = `归档大类${suffix}`;
    const archChildName = `归档子类${suffix}`;
    const activeOrderName = `排序测试${suffix}`;
    const archTxNote = `归档回显流水${suffix}`;

    await page.goto('/settings?tab=categories');
    // 创建用于级联归档和编辑回显测试的一级 + 二级分类
    await page.getByRole('button', { name: '新建分类' }).click();
    await page.getByPlaceholder('例如：早安咖啡').fill(archParentName);
    await page.getByRole('button', { name: '保存分类' }).click();
    await expect(page.getByText(archParentName).first()).toBeVisible();

    await page.getByRole('button', { name: '添加二级分类' }).click();
    await page.getByPlaceholder('例如：早安咖啡').fill(archChildName);
    await page.getByRole('button', { name: '保存分类' }).click();
    await expect(page.getByText(archChildName).first()).toBeVisible();

    // 在列表末尾再创建一个活跃大类，并验证排序持久化
    await page.getByRole('button', { name: '新建分类' }).click();
    await page.getByPlaceholder('例如：早安咖啡').fill(activeOrderName);
    await page.getByRole('button', { name: '保存分类' }).click();
    await expect(page.getByText(activeOrderName).first()).toBeVisible();

    const activeRowBefore = page
      .locator('div.cursor-pointer')
      .filter({ hasText: activeOrderName })
      .first();
    await activeRowBefore.getByRole('button', { name: '上移', exact: true }).click();
    await page.waitForTimeout(300);
    await page.reload();
    if (isMobile) {
      await expect(page.getByTestId('settings-mobile-detail')).toBeVisible();
    }
    await expect(page.getByText(activeOrderName).first()).toBeVisible();
    const topNamesAfterReload = await page
      .locator('div.cursor-pointer .text-sm.font-semibold')
      .evaluateAll((els) => els.map((el) => (el.textContent || '').trim()));
    expect(topNamesAfterReload.indexOf(activeOrderName)).toBeLessThan(
      topNamesAfterReload.indexOf(archParentName),
    );

    // 记一笔使用 archChildName 的流水，供后续归档回显与筛选验证
    const allCatsRes = await page.request.get('/api/v1/categories?includeArchived=true');
    const allCatsJson = (await allCatsRes.json()) as {
      items: Array<{ id: string; name: string; parentId: string | null; isArchived: boolean }>;
    };
    const archParentCat = allCatsJson.items.find((c) => c.name === archParentName)!;
    const archChildCat = allCatsJson.items.find((c) => c.name === archChildName)!;
    expect(archParentCat).toBeDefined();
    expect(archChildCat).toBeDefined();

    await page.goto('/');
    if (isMobile) {
      await page.getByTestId('mobile-quick-add-btn').click();
    } else {
      await page.locator('h1').click();
      await page.keyboard.press('n');
    }
    await expect(panel).toBeVisible();
    await page.getByTestId(`cat-btn-${archParentCat.id}`).click();
    await page.getByTestId(`cat-child-${archChildCat.id}`).click();
    for (const ch of ['1', '2']) {
      await panel.getByRole('button', { name: ch, exact: true }).click();
    }
    await panel.getByPlaceholder(/添加备注/).fill(archTxNote);
    await page.getByTestId('quick-add-submit').click();
    await expect(panel).toBeHidden();

    // 归档一级大类（确认弹窗提示级联归档），并验证子分类同步归档
    await page.goto('/settings?tab=categories');
    if (isMobile) {
      await expect(page.getByTestId('settings-mobile-detail')).toBeVisible();
    }
    await page.getByText(archParentName).first().click();
    await page.getByRole('button', { name: '归档', exact: true }).click();
    await expect(page.getByText('其下属活跃二级分类也将一并归档')).toBeVisible();
    await page.getByRole('button', { name: '确认归档' }).click();
    await expect(page.getByText('已归档「' + archParentName + '」')).toBeVisible();

    const afterCascadeJson = (await (
      await page.request.get('/api/v1/categories?type=expense&includeArchived=true')
    ).json()) as { items: Array<{ id: string; isArchived: boolean }> };
    expect(afterCascadeJson.items.find((c) => c.id === archParentCat.id)?.isArchived).toBe(true);
    expect(afterCascadeJson.items.find((c) => c.id === archChildCat.id)?.isArchived).toBe(true);

    // 隐藏归档状态下对活跃项做一次上移/下移，验证已归档分类相对索引保持不变（未被挤到末尾）
    const activeTopIdxBefore = await page
      .request.get('/api/v1/categories?type=expense&includeArchived=true')
      .then((r) => r.json())
      .then((j: { items: Array<{ id: string; parentId: string | null }> }) =>
        j.items.filter((c) => !c.parentId).map((c) => c.id).indexOf(archParentCat.id),
      );
    const activeRowForSwap = page
      .locator('div.cursor-pointer')
      .filter({ hasText: activeOrderName })
      .first();
    await activeRowForSwap.getByRole('button', { name: '上移', exact: true }).click();
    await page.waitForTimeout(300);
    await activeRowForSwap.getByRole('button', { name: '下移', exact: true }).click();
    await page.waitForTimeout(300);
    const activeTopIdxAfter = await page
      .request.get('/api/v1/categories?type=expense&includeArchived=true')
      .then((r) => r.json())
      .then((j: { items: Array<{ id: string; parentId: string | null }> }) =>
        j.items.filter((c) => !c.parentId).map((c) => c.id).indexOf(archParentCat.id),
      );
    expect(activeTopIdxAfter).toBe(activeTopIdxBefore);

    // 直接访问 /transactions（不带参数），验证分类筛选下拉直接包含已归档分类
    await page.goto('/transactions');
    if (isMobile) {
      await page.getByTestId('tx-filter-trigger').click();
      await page.getByRole('combobox', { name: '抽屉内按分类筛选' }).click();
    } else {
      await page.getByRole('combobox', { name: '按分类筛选' }).click();
    }
    await expect(page.getByRole('option', { name: new RegExp(`${archParentName}.*已归档`) })).toBeVisible();
    await page.keyboard.press('Escape');
    if (isMobile) {
      await page.getByRole('button', { name: /查看结果/ }).click();
      await expect(page.getByRole('dialog', { name: '筛选流水' })).toBeHidden();
    }

    // 编辑该笔使用已归档分类的流水：误点其他分类后原已归档分类仍保留，且按 Tab 不劫持切换收支类型
    const archRow = page.getByTestId('tx-row').filter({ hasText: archTxNote }).first();
    await expect(archRow).toBeVisible();
    await archRow.click();
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('quick-add-selected-category')).toContainText(archChildName);
    await expect(page.getByTestId('quick-add-selected-category')).toContainText('已归档');

    // 误点其他一级分类后，原已归档大类应仍保留在宫格中，并可点回原二级分类
    await page.getByTestId('cat-btn-cat_exp_food').click();
    await expect(page.getByTestId(`cat-btn-${archParentCat.id}`)).toBeVisible();
    await page.getByTestId(`cat-btn-${archParentCat.id}`).click();
    await expect(page.getByTestId(`cat-child-${archChildCat.id}`)).toBeVisible();
    await page.getByTestId(`cat-child-${archChildCat.id}`).click();
    await expect(page.getByTestId('quick-add-selected-category')).toContainText(archChildName);

    // 面板内按 Tab 不应强行切走收支类型
    await page.getByTestId('cat-btn-cat_exp_food').focus();
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('quick-add-selected-category')).not.toContainText('账户转账');
    await expect(page.getByTestId('cat-btn-cat_exp_food')).toBeVisible();
    await page.getByRole('button', { name: '关闭面板' }).click();
    await expect(panel).toBeHidden();

    // 新增态下已归档大类不应出现在宫格中
    if (isMobile) {
      await page.getByTestId('mobile-quick-add-btn').click();
    } else {
      await page.keyboard.press('n');
    }
    await expect(panel).toBeVisible();
    await expect(page.getByTestId(`cat-btn-${archParentCat.id}`)).toHaveCount(0);
    await page.getByRole('button', { name: '关闭面板' }).click();
    await expect(panel).toBeHidden();
  });
});
