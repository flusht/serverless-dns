/*
 * Copyright (c) 2021 RethinkDNS and its authors.
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import * as util from "./commons/util.js";
import { handleRequest } from "./core/doh.js";
import "./core/workers/config.js";
import * as system from "./system.js";

export default {
  // workers/runtime-apis/fetch-event#syntax-module-worker
  async fetch(request, env, context) {
    return await serveDoh(request, env, context);
  },
};

function serveDoh(request, env, ctx) {
  // Set the live env on every request, before anything else. The
  // "prepare" event below is sticky, so it only fires once per isolate;
  // relying on it alone would leave a warm isolate (or a manager built
  // before wenv existed) reading stale / default env values forever.
  // EnvManager.get() consults globalThis.wenv live, so this makes
  // dashboard variables such as CF_DNS_RESOLVER_URL take effect.
  globalThis.wenv = env;

  // on Workers, the network-context is only available in an event listener
  // and so, publish system prepare from here instead of from main which
  // runs in global-scope.
  system.pub("prepare", { env: env });

  const event = util.mkFetchEvent(
    request,
    null,
    ctx.waitUntil.bind(ctx),
    ctx.passThroughOnException.bind(ctx)
  );

  return new Promise((accept) => {
    system
      .when("go")
      .then((_v) => {
        return handleRequest(event);
      })
      .then((response) => {
        accept(response);
      })
      .catch((e) => {
        console.error("server", "serveDoh err", e);
        accept(util.respond405());
      });
  });
}
