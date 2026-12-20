# CodexSkin-Noa

Windows 版 Codex 的非官方白雪乃爱主题。烟花背景在切换对话时保持常驻，正文区域有独立遮罩，代码块保留深色底。输入框、菜单和思考等级浮窗使用局部毛玻璃。

![离线示例中的对话、代码块和烟花背景](docs/preview.png)

## 在 Windows 上运行

需要 Windows x64、Node.js、.NET Framework 4.x 的 64 位 C# 编译器，以及 Microsoft Store 安装的 OpenAI.Codex。项目针对客户端 `26.1215.5372.0` 编写，其他版本的界面结构和应用别名可能不同。构建无需安装 npm 依赖。

在项目根目录打开 PowerShell，执行以下命令。

```powershell
node build.js
Start-Process -FilePath '.\dist\预览.html'
```

预览页使用模拟对话，输入不会发送，设置和客户端分开保存。只想看预览时可以运行 `node build.js --preview`，无需 C# 编译器。

1. 保存工作，等任务结束后从系统托盘完全退出 ChatGPT。仅关闭窗口时，原版可能还在后台运行。
2. 双击 `dist\Codex美化.exe`。如果原版仍在运行，按提示退出后点「重试」。
3. 按 **Alt + Shift + B** 打开背景设置，按 **Esc** 关闭面板。设置自动保存在本机。
4. 按 **Alt + Shift + F** 切换专注模式，再按一次恢复主题。想使用原版时，完全退出后从开始菜单的 ChatGPT 启动。

## 外观和动效

- 「清晰阅读」「均衡」「突出底图」三个预设可快速调节背景和正文遮罩。首页、对话、侧栏、输入框以及画面位置可以单独设置。
- 毛玻璃模糊范围为 0 至 32 像素，默认 20 像素。聊天内容切换时有 165 毫秒的淡入上移动效。
- 可以分别关闭交互动效和烟花粒子。窗口隐藏、启用专注模式或系统要求减少动态时，粒子暂停。
- 思考等级只调整外观，实际档位和可用性由客户端决定。

## 快捷方式和登录启动

构建不会更改桌面图标、注册表或启动项。可把生成的 EXE 放到固定位置，再创建桌面快捷方式。

要随 Windows 登录启用主题，先在 Windows 设置的「应用 → 启动」里关闭原版 ChatGPT。按 **Win + R** 输入 `shell:startup`，把美化启动器的快捷方式放进该文件夹。两个入口同时自启时，原版可能先启动，导致美化无法加载。要撤销，移出这个快捷方式并恢复原版启动设置。

## 工作方式与测试

启动器通过 Windows 应用别名 `chatgpt-desktop.exe` 启动新进程，使用继承的匿名管道和 Chromium 调试协议，在应用页面的隔离环境中加载主题。管道有页面调试权限，请只运行可信构建。程序不开启 TCP 调试端口，不修改客户端安装文件。图片和样式都嵌入 EXE，外观脚本按界面元素定位，不采集聊天正文。

```powershell
node build.js --test
.\tests\verify.exe
```

测试使用独立浏览器配置和本地示例，覆盖对话切换、毛玻璃、菜单、专注模式和设置持久化。默认使用 Edge，也可将环境变量 `CX_TEST_BROWSER` 设为 Chrome for Testing 的 headless shell 路径。离线测试无法验证真实客户端的加载耗时或登录自启。

## 素材与参考

背景为《天使纷扰》白雪乃爱烟花 CG，见 [B 站图文](https://www.bilibili.com/opus/1079029087705497666)。图片版权归原权利人所有。更换背景时，将自己的 16∶9 PNG 放到 `assets/background.png` 后重新构建。动效与启动方式参考了 [Neri Desktop Theme](https://github.com/NeriAmor/Codex_Neri_theme)。
