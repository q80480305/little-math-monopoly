# 小小数学大富翁：奇妙乐园 · Little Math Monopoly

[打开游戏](https://q80480305.github.io/little-math-monopoly/)

面向 4 至 6 岁儿童的数学启蒙网页游戏。孩子选择动物伙伴，在奇妙乐园里掷骰子、走过四条主题街道，完成数数、加减、比较、分解和找规律挑战。

## 运行

    npm ci
    npm run dev

使用 Node.js 22.12 或以上的 22.x 版本。开发服务器地址为 [http://127.0.0.1:5178/](http://127.0.0.1:5178/)。

## 验证与发布

    npm run typecheck
    npm test
    npx playwright install chromium webkit
    npm run test:e2e
    npm run build

GitHub Pages 从 `gh-pages` 分支根目录发布。源码在 `main` 分支，每次更新网页需将 `dist/` 中的生产构建同步到发布分支。

[游戏设计](docs/GAME_DESIGN.md) · [开发说明](docs/DEVELOPMENT.md) · [测试报告](docs/TEST_REPORT.md)

## 玩法

- 单人模式由小伙伴陪玩，亲子模式支持两位玩家轮流行动。
- 背景音乐、普通话语音和玩法音效可以分别开关，设备没有普通话语音时仍可看图完成游戏。
- 彩虹桥和迷雾森林是冒险关卡，答对数学题才能通过，场景会用闪光、漂浮光点和角色动画提示孩子正在闯关。
- 进度、设置和未结束的回合保存在浏览器本地存储中。

## 许可与素材

第三方运行时依赖的许可全文见 [`public/THIRD_PARTY_NOTICES.txt`](public/THIRD_PARTY_NOTICES.txt)，原创和第三方素材清单见 [`docs/ASSET_LIST.md`](docs/ASSET_LIST.md)。
