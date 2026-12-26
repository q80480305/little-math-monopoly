# 小小数学大富翁测试报告

需求第十六节的 **22 项验收场景全部通过**。本次在 macOS arm64、Node.js 22.22.2、npm 10.9.7 上完成本地验证。

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 干净安装 | 分别执行 `npm ci` 和 `npm install` | 均通过 |
| 类型检查与生产构建 | `npm run typecheck`、`npm run build` | 均通过 |
| Vitest 单元测试 | `npm test` | 86/86 通过 |
| Playwright 端到端测试 | `npm run test:e2e -- --workers=3` | 57/57 通过 |

Playwright 在桌面 Chromium、模拟 Pixel 7 的 Chromium 和模拟 iPhone 13 的 WebKit 上各运行 19 项，含 6 项对局、5 项设置与语音、8 项布局。[浏览器配置](../playwright.config.ts)

## 第十六节验收记录

| 编号 | 场景 | 通过的行为与对应测试 |
| --- | --- | --- |
| 1 | 首页开始 | 从首页进入单人和亲子模式，选角、选难度后显示 24 格棋盘，骰子可用。[开局流程](../tests/e2e/journey.spec.ts#L13) |
| 2 | 角色选择 | 亲子双方分别选小熊、小狐狸，顺序正确。再次开局能看到上次角色并改选小猫。[双人选角](../tests/e2e/journey.spec.ts#L170) · [偏好回填](../tests/e2e/settings.spec.ts#L182) |
| 3 | 难度选择 | 单人分别进入初级、中级，亲子进入进阶，存档记录所选难度。[三档开局](../tests/e2e/journey.spec.ts) |
| 4 | 掷骰 | 初级点数为 1–3，中级和进阶为 1–6。双击只掷一次。[点数范围](../tests/unit/engine.test.ts#L70) · [双击掷骰](../tests/e2e/journey.spec.ts#L127) |
| 5 | 逐格移动 | 每步位置增加一格，步数等于点数时落地。重复计时回调不会多走一步。[移动与落地](../tests/unit/engine.test.ts#L83) |
| 6 | 起点奖励 | 停在或经过起点只奖励一次。经过时金币从 5 增至 7，再走完余下步数。[到达与经过起点](../tests/unit/engine.test.ts#L352) |
| 7 | 购买商店 | 单人双题答完后，第 1 格归孩子所有，直接回到孩子的下一回合。[单人整局](../tests/e2e/journey.spec.ts#L128) |
| 8 | 扣除金币 | 购买时显示 `5 − 2 = 3`，重复购买指令不会再次扣款。[购买提示](../tests/e2e/journey.spec.ts#L73) · [购买账目](../tests/unit/engine.test.ts#L105) |
| 9 | 余额不足 | 0 金币时直接购买无效，参观免费。帮忙答对后得 3 枚，返回原店购买后余额为 0。[帮忙回店](../tests/unit/engine.test.ts#L124) · [免费参观](../tests/unit/engine.test.ts#L160) |
| 10 | 收取参观费 | 访客支付 1 枚，店主收到 1 枚。店主已有 10 枚时改得 1 颗星。[双人账目](../tests/unit/engine.test.ts#L140) |
| 11 | 自营店收入 | 回到自己的店，金币从 5 增至 6。亲子最后一步的收入计入结算。[店铺收入](../tests/unit/engine.test.ts#L160) · [结算明细](../tests/e2e/journey.spec.ts#L188) |
| 12 | 数学挑战 | 到达数学格、彩虹桥或迷雾森林显示题目和三个选项。答对冒险题才能通过场景，经过游乐场时练习数不足也会触发补题，答完继续走。[答题流程](../tests/e2e/journey.spec.ts#L43) · [游乐场](../tests/unit/engine.test.ts#L250) |
| 13 | 加法 | 界面演示 `1 + 2 = 3`，生成器覆盖和为 5、10 的上界。[整局答题](../tests/e2e/journey.spec.ts#L73) · [边界值](../tests/unit/math.test.ts#L109) |
| 14 | 减法 | 界面演示 `2 − 1 = 1`，全部拿走时答案为 0，选项包含 0。[整局答题](../tests/e2e/journey.spec.ts#L73) · [减至零](../tests/unit/math.test.ts#L109) |
| 15 | 答错重试 | 连错五次保留原题，金币不变。界面可重听、看演示再答。[连续重试](../tests/unit/engine.test.ts#L186) · [提示与演示](../tests/e2e/journey.spec.ts#L43) |
| 16 | 答对奖励 | 普通题答对得 2 枚金币，答对数加 1，双击正确答案只结算一次。[奖励校验](../tests/e2e/journey.spec.ts#L43) |
| 17 | 单人参与角色 | 单人只显示孩子选择的角色卡与棋子，商店答题后继续孩子的下一回合。旧版含 NPC 的存档恢复后会移除 NPC 回合与其商店，亲子双人轮流仍正常。[单人回合和旧存档](../tests/e2e/journey.spec.ts#L128) · [回合规则](../tests/unit/engine.test.ts) |
| 18 | 结束条件 | 单人按孩子圈数结束。亲子任一人达标后走完本轮，第二位先达标也显示 `1 / 1 圈` 并进入结算。[回合规则](../tests/unit/engine.test.ts#L384) · [第二位先达标](../tests/e2e/journey.spec.ts#L188) |
| 19 | 重新开始 | 暂停页和结算页均可重开。回到第 1 回合和起点，金币恢复为 5，店铺归属清空。[再玩一次](../tests/e2e/journey.spec.ts#L73) · [暂停重开](../tests/e2e/journey.spec.ts#L127) |
| 20 | 刷新恢复 | 移动中刷新后暂停在原位置，继续走完剩余步数。难度、圈数、语音与音量设置保留。[断点恢复](../tests/e2e/journey.spec.ts#L127) · [家长设置](../tests/e2e/settings.spec.ts#L25) |
| 21 | 手机布局 | 检查棋盘 24 格互不重叠、棋子对位、页面与弹窗无滚动溢出，按钮在屏内且中心可点。[八种尺寸](../tests/e2e/layout.spec.ts) |
| 22 | 无语音游玩 | 缺少语音接口时可移动、答题和换回合。服务拒绝访问时仍可进入题目并查看演示入口。[接口缺失](../tests/e2e/journey.spec.ts#L127) · [服务被阻止](../tests/e2e/settings.spec.ts#L154) |

## 专项检查与验证范围

- 数学题生成器每档以固定种子随机出 200 题，共 600 题。逐题核对答案、图示、文案、三个互异选项及最近 10 题去重，另测比较、拆分、缺数题的动画数字与实物数量。[生成器](../tests/unit/math.test.ts#L71) · [图示](../tests/unit/mathChallenge.test.tsx)
- 单人模式的 1 圈、3 圈和亲子模式的 2 圈、3 圈对局均逐步保存和恢复，直至结算。旧版单人 NPC 回合和 NPC 商店在加载时会被清理。暂停、继续、重开后，过期动作均被忽略。[存档与重复指令](../tests/unit/engine.test.ts#L413)
- Chromium 额外复核了 0 金币帮忙后回店和超出 10 枚的金币转星，两项均通过，单独计数。
- 手机测试使用浏览器设备模拟。语音测试核对普通话请求的文本、语言、音量、数步、重播及异常处理，真机扬声器的实际听感尚未验证。[浏览器语音](../tests/e2e/settings.spec.ts#L76) · [音频异常](../tests/unit/audio.test.ts)
