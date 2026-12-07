"use client";
import { useMutation } from "@tanstack/react-query";
import { useAccount, useSignMessage } from "wagmi";
import { createSiweMessage } from "viem/siwe";
import { APP_NAME, ELYSIUM } from "@called/core";
import { getClient } from "./index";
import { useAuthActions } from "./hooks";
import { toast, errMsg } from "./store";

/** SIWE: nonce → EIP-4361 message (chainId 99901) → wallet signature → verify. */
export function useSiweSignIn() {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { after } = useAuthActions();
  return useMutation({
    mutationFn: async () => {
      if (!address) throw new Error("Connect a wallet first");
      const client = getClient();
      const { nonce } = await client.getNonce();
      const message = createSiweMessage({
        domain: window.location.host,
        address,
        statement: `Sign in to ${APP_NAME}. This request will not trigger a transaction or cost any gas.`,
        uri: window.location.origin,
        version: "1",
        chainId: ELYSIUM.chainId,
        nonce,
        issuedAt: new Date(),
      });
      const signature = await signMessageAsync({ message });
      return client.verify({ message, signature });
    },
    onSuccess: (me) => { after(me); toast.success("Signed in", `Welcome, ${me.displayName}`); },
    onError: (e) => {
      const m = errMsg(e);
      toast.error("Sign-in failed", /reject|denied/i.test(m) ? "Signature request was rejected." : m);
    },
  });
}
