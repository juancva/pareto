import http from "node:http";

const PORT = 55400;
const people = new Map();

function json(res, value) {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(value));
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://host.docker.internal:${PORT}`);
    if (url.pathname === "/next-person") {
      people.set("next", url.searchParams.get("email"));
      return json(res, { ok: true });
    }
    if (url.pathname === "/login/oauth/authorize") {
      const back = new URL(url.searchParams.get("redirect_uri"));
      back.searchParams.set("code", people.get("next"));
      back.searchParams.set("state", url.searchParams.get("state"));
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }
    if (url.pathname === "/login/oauth/access_token") {
      let body = "";
      req.on("data", (part) => (body += part));
      req.on("end", () => json(res, { access_token: new URLSearchParams(body).get("code"), token_type: "bearer", scope: "user:email" }));
      return undefined;
    }
    const email = (req.headers.authorization ?? "").replace(/^(Bearer|token) /i, "");
    const id = [...email].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 1_000_000_007, 7);
    if (url.pathname.endsWith("/user/emails")) return json(res, [{ email, primary: true, verified: true }]);
    if (url.pathname.endsWith("/user")) return json(res, { id, login: "walker", name: "Gita Hub", email, avatar_url: "" });
    res.writeHead(404);
    return res.end();
  })
  .listen(PORT, "0.0.0.0", () => console.log(`stand-in GitHub on ${PORT}`));
