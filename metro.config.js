// Learn more https://docs.expo.dev/guides/customizing-metro
const http = require('http');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/**
 * Khi chạy bản web lúc dev (expo start --web, cổng 8081), app gọi API cùng origin qua `/api`
 * và Metro chuyển tiếp sang backend. Trình duyệt không còn gửi request cross-origin nên không
 * phụ thuộc danh sách CORS_ALLOWED_ORIGINS của backend. Đổi đích bằng biến API_PROXY_TARGET.
 */
const API_PREFIX = '/api/';
const target = new URL(process.env.API_PROXY_TARGET || 'http://localhost:8083');

const proxyToBackend = (req, res) => {
  const headers = { ...req.headers, host: target.host };
  // Bỏ Origin/Referer để backend coi đây là request cùng origin, không áp kiểm tra CORS
  delete headers.origin;
  delete headers.referer;

  const upstream = http.request(
    { protocol: target.protocol, hostname: target.hostname, port: target.port, method: req.method, path: req.url, headers },
    (backendRes) => {
      res.writeHead(backendRes.statusCode || 502, backendRes.headers);
      backendRes.pipe(res);
    }
  );
  upstream.on('error', (error) => {
    if (res.headersSent) return res.destroy(error);
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: `Không kết nối được backend ${target.origin}: ${error.message}` }));
  });
  // Người dùng hủy request (đổi màn hình) thì hủy luôn request tới backend
  res.on('close', () => {
    if (!res.writableFinished) upstream.destroy();
  });
  req.pipe(upstream);
};

const previousEnhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const next = previousEnhance ? previousEnhance(middleware, server) : middleware;
  return (req, res, done) => {
    if (req.url && req.url.startsWith(API_PREFIX)) return proxyToBackend(req, res);
    return next(req, res, done);
  };
};

module.exports = config;
