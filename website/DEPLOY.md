# CUBE TO XMP 官网云服务器部署指南

`website/` 目录是一个**纯静态网站**（零后端、零数据库、无需 Node 构建步骤），直接放进云服务器的 Nginx 网站根目录即可上线。

---

## 1. 最快手动部署（Ubuntu / Debian + Nginx）

1. 将本仓库里的整个 `website/` 目录上传到服务器（例如 `/var/www/cube-to-xmp/`）：
   ```bash
   scp -r ./website/* root@你的服务器IP:/var/www/cube-to-xmp/
   ```

2. 参考同目录的 `nginx.conf.example` 创建站点配置：
   ```bash
   sudo cp /var/www/cube-to-xmp/nginx.conf.example /etc/nginx/sites-available/cube-to-xmp
   # 把里面的 your-domain.com 改成你的实际域名
   sudo nano /etc/nginx/sites-available/cube-to-xmp
   sudo ln -s /etc/nginx/sites-available/cube-to-xmp /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```

3. 一键开启免费 HTTPS（微信/浏览器必备，提升下载信任感）：
   ```bash
   sudo apt update && sudo apt install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d your-domain.com
   ```

---

## 2. 连接 GitHub 仓库（双向导流 + 自动同步部署）

### 双向导流
- 进入你的 GitHub 仓库主页 `https://github.com/OwenWhw/CUBE-to-XMP`，点右上角 **About** 齿轮图标，把官网域名填进 **Website** 栏。
- 在 `README.md` 和 `README.en.md` 顶部加上「官方网站 / Official Website」链接。
- 官网已经内置了 **GitHub Star 实时拉取** 与 **Releases 最新版自动同步**，以后发布新版本（如 `v3.1.0`）时，官网的版本号和各平台 `.zip` 下载直链会自动更新，无需改网页代码。

### 社交分享卡片域名修正（强烈建议）
上线绑定正式域名后，把 `website/index.html` 里的两处 `og:image` / `twitter:image` 改成带完整域名的绝对地址，这样微信、X、Discord 转发时封面图显示最稳定：
```html
<meta property="og:image" content="https://your-domain.com/assets/og-cover.jpg">
<meta name="twitter:image" content="https://your-domain.com/assets/og-cover.jpg">
```

### 进阶：推送代码自动同步到云服务器（可选）
在 GitHub 仓库 **Settings → Secrets and variables → Actions** 中添加：
- `SERVER_HOST`：服务器 IP
- `SERVER_USER`：登录用户名（如 `root`）
- `SERVER_SSH_KEY`：SSH 私钥

然后创建 `.github/workflows/deploy-website.yml`，每次修改 `website/` 目录并 `git push` 时自动通过 `rsync` 同步到云服务器。
