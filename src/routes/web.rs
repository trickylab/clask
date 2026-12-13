use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::{LimitUploads, Throttle};
use laravel::prelude::*;

use crate::http::handlers::{
    channel_invitations, channel_members, channel_reads, channels, direct_messages, files, home, invites, members,
    messages, passwords, profiles, reactions, registrations, replies, search, sessions,
};

pub fn routes(route: &mut Router) {
    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", sessions::create);
        route
            .post("/login", sessions::store)
            .middleware(Throttle::per_minute(10).bucket("login"));
        route.get("/register", registrations::create);
        route
            .post("/register", registrations::store)
            .middleware(Throttle::per_minute(10).bucket("register"));
    });

    route.middleware(Authenticate).group(|route| {
        route.get("/", home::show);
        route.post("/logout", sessions::destroy);
        route.get("/channels", channels::index);
        route.post("/channels", channels::store);
        route.get("/channels/{channel:name}", channels::show);
        route.patch("/channels/{channel:name}", channels::update);
        route.post("/channels/{channel:name}/members", channel_members::store);
        route.delete("/channels/{channel:name}/members", channel_members::destroy);
        route.post("/channels/{channel:name}/invitations", channel_invitations::store);
        route.post("/channels/{channel:name}/read", channel_reads::store);
        route
            .post("/channels/{channel:name}/files", files::store)
            .middleware(LimitUploads::megabytes(12))
            .middleware(Throttle::per_minute(60).bucket("upload"));
        route.get("/files/{attachment}", files::show);
        route.post("/dms", direct_messages::store);
        route.get("/members", members::index);
        route
            .get("/search", search::index)
            .middleware(Throttle::per_minute(30).bucket("search"));
        route.post("/invites", invites::store);
        route.get("/settings", passwords::show);
        route.patch("/settings/profile", profiles::update);
        route
            .put("/settings/password", passwords::update)
            .middleware(Throttle::per_minute(5).bucket("password"));
        route.get("/channels/{channel:name}/messages", messages::index);
        route.post("/channels/{channel:name}/messages", messages::store);
        route.patch("/messages/{message}", messages::update);
        route.delete("/messages/{message}", messages::destroy);
        route.post("/messages/{message}/reactions", reactions::store);
        route.delete("/messages/{message}/reactions/{emoji}", reactions::destroy);
        route.get("/messages/{message}/replies", replies::index);
        route.post("/messages/{message}/replies", replies::store);
    });

    route.fallback(async || laravel::abort(404));
}
