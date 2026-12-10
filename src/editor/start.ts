import "../splash";
import "./install";

// The installed application's offline copy (see editor_sw.js in
// vite.config.ts), limited to the editor's page: the player embedded by
// other pages stays served by the network. Registered once the editor is
// loaded: its copy must not slow down the page's own files.
void import("./main").then(() => {
    if (import.meta.env.PROD)
        void navigator.serviceWorker?.register("editor_sw.js", {
            scope: "editor",
        });
});
