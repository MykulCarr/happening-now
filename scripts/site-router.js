// The site Worker, production (news-pages, thegnus.net) and beta
// (news-pages-beta, beta.thegnus.net). Both are Workers custom domains, so
// Cloudflare makes the DNS records. This hands /v1/* to the API Worker over
// a service binding and serves everything else from the staged site. The
// beta API therefore has no public address of its own: it is only reachable
// through the beta site, which sits behind Cloudflare Access.
//
// Static files never reach this code: assets are matched first, and only a
// request with no matching file (every /v1/* call) runs the Worker.
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/v1/")) return env.API.fetch(request);
    return env.ASSETS.fetch(request);
  },
};
