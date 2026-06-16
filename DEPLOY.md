# 在线部署说明

本项目已支持两种运行方式：

1. 本地完整源码演示：运行 `python run.py`，访问 `http://127.0.0.1:8000`。
2. 纯静态在线演示：直接托管 `frontend/` 目录，适用于 GitHub Pages、Vercel、Netlify、Cloudflare Pages 等平台。

## 推荐方式：Vercel / Netlify 拖拽部署

将 `huijian-turing-static-site.zip` 解压后，把解压出的文件夹拖拽到平台部署页面。

注意：解压后的目录根部必须直接包含：

```text
index.html
assets/
```

## GitHub Pages

把 `frontend/` 目录里的所有文件上传到 GitHub 仓库根目录，开启 Pages 后即可得到长期链接。

## 静态演示如何工作

前端优先请求 `/api/*` 后端接口；如果部署平台没有后端，前端会自动回退到：

```text
assets/data/demo-review.json
assets/data/rules.json
assets/data/benchmarks.json
```

因此静态站也能完整展示：AI 审图结论、CAD 风险标注、问题队列、讲解台、风险热力、报告导出和演示模式。

