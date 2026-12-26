# 奇妙乐园素材清单

## 游戏插画

项目用本地脚本绘制了 26 张 SVG，并将乐园全景从矢量图渲染为 1 张 WebP。下表路径均相对于 [public/assets/](../public/assets/)。

| 目录 | 文件 | 画面与用途 |
| --- | --- | --- |
| scenes/ | park.webp | 1800 × 1200 乐园全景，用于页面背景和棋盘中央 |
| characters/ | rabbit.svg、bear.svg、cat.svg、fox.svg | 小兔子、小熊、小猫、小狐狸，用于首页、选角、棋子、玩家头像和结算 |
| shops/ | apple.svg、juice.svg | 水果街的苹果屋、果汁店 |
| shops/ | carrot.svg、honey.svg | 动物街的胡萝卜屋、蜂蜜屋 |
| shops/ | icecream.svg、balloon.svg | 游乐街的冰淇淋店、气球店 |
| shops/ | shell.svg、star.svg | 宝藏街的贝壳屋、星星屋 |
| items/ | apple.svg、balloon.svg、carrot.svg | 数数、比较和加减演示中的苹果、气球、胡萝卜 |
| items/ | coin.svg、star.svg | 数学实物、玩家余额、交易动画和结算统计 |
| items/ | flag.svg、math.svg、clover.svg | 起点与圈数、数学挑战、幸运格 |
| items/ | chest.svg、park.svg、rest.svg | 宝箱、游乐场、休息站及对应事件 |
| items/ | dice.svg、gift.svg、trophy.svg | 掷骰按钮与网站图标、答题奖励、结算奖杯 |

换图时在对应目录覆盖同名文件，保留角色 300 × 352、商店 240 × 240、物品 128 × 128 的 SVG 视框比例。每张计数图只画一个物品，保证孩子看到的数量与朗读一致。修改路径时同步更新 [素材映射](../src/game/assets/assetManifest.ts)，骰子图标还用于 [index.html](../index.html)。

## 声音

- 浏览器通过 Web Speech API 朗读回合提示、步数、题目和讲解，优先选用普通话语音。设备缺少可用语音时，游戏继续显示文字与图示。语音选择和语速见 [speechManager.ts](../src/game/audio/speechManager.ts)，题目用词与量词见 [mathLanguage.ts](../src/game/math/mathLanguage.ts)。
- 背景旋律与和弦伴奏由 Web Audio API 实时合成，可单独开关。乐句见 [backgroundMusic.ts](../src/game/audio/backgroundMusic.ts)。点击、掷骰、走步、金币、答对、提示、通关、开箱、购买、做客、答错、星星和休息共 13 种音效同样实时合成，见 [soundManager.ts](../src/game/audio/soundManager.ts)。

## 字体与界面图标

| 来源与版本 | 用途 | 版权与许可 |
| --- | --- | --- |
| @fontsource-variable/nunito 5.3.1 | 数字与英文 | © 2014 The Nunito Project Authors，SIL OFL 1.1 |
| @fontsource/zcool-kuaile 5.3.1 | 中文标题 | © 2018 The ZCOOL KuaiLe Project Authors，SIL OFL 1.1 |
| lucide-react 0.468.0 | 导航、设置、音量、暂停、方向箭头等 | Lucide Contributors（2022），ISC。部分来自 Cole Bemis 的 Feather（2013–2022，MIT） |

字体从 [src/main.tsx](../src/main.tsx) 引入，界面组件按需导入图标。

## 发布时保留许可

[第三方声明](../public/THIRD_PARTY_NOTICES.txt) 收录了两款字体、Lucide、React、React DOM、Scheduler 和 Vite 模块预加载兼容代码的版权声明与许可全文。执行 `npm run build` 后，随游戏一起发布 `dist/THIRD_PARTY_NOTICES.txt`。

升级依赖时，按 `package-lock.json` 核对实际版本，并从对应的 `node_modules/<包名>/LICENSE` 更新声明。Vite 的核心许可位于 `node_modules/vite/LICENSE.md` 开头。
