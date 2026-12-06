/** Per-screen head tags; every route calls this from its own head(). */
export const seo = (title: string, description: string) => ({
  meta: [
    { title: `${title} · دبّرها` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} · دبّرها` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ],
});
