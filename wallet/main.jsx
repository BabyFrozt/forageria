// Forageria wallet island — Privy + Solana (7-wallet list) bundled by Vite into
// public/js/wallet.bundle.js and mounted into the vanilla game's HUD.
// Also exposes window.ForageriaWallet.saveScoreOnChain(score,name) which writes the
// high score on-chain (Solana devnet) as a signed memo transaction.
import { Buffer } from 'buffer';
if (typeof window !== 'undefined' && !window.Buffer) window.Buffer = Buffer;

import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PrivyProvider, usePrivy } from '@privy-io/react-auth';
import { toSolanaWalletConnectors, useWallets, useSignAndSendTransaction } from '@privy-io/react-auth/solana';
import { Connection, Transaction, TransactionInstruction, PublicKey } from '@solana/web3.js';

const APP_ID = window.__PRIVY_APP_ID__ || 'cmqfime4701j20cjjnpulsfre';
const GAME_TOKEN_KEY = 'forageria.token';
const MEMO_PROGRAM = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
// Solana mainnet-beta (real SOL — high scores are written on-chain for real)
const RPC = 'https://api.mainnet-beta.solana.com';
const CHAIN_CAIP = 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp';

const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '');

// imperative bridge so the (non-React) game can trigger an on-chain write
const api = { wallet: null, sign: null, getToken: null };
window.ForageriaWallet = window.ForageriaWallet || {};
window.ForageriaWallet.isConnected = () => !!api.wallet;
window.ForageriaWallet.address = () => (api.wallet ? api.wallet.address : null);
window.ForageriaWallet.saveScoreOnChain = async (score, name) => {
  if (!api.wallet || !api.sign) throw new Error('Wallet not connected');
  const conn = new Connection(RPC, 'confirmed');
  const pubkey = new PublicKey(api.wallet.address);
  const { blockhash } = await conn.getLatestBlockhash();
  const memo = JSON.stringify({ g: 'forageria', p: (name || '').slice(0, 16), s: score, t: Date.now() });
  const tx = new Transaction({ feePayer: pubkey, recentBlockhash: blockhash });
  tx.add(new TransactionInstruction({ keys: [], programId: MEMO_PROGRAM, data: Buffer.from(memo, 'utf8') }));
  const serialized = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
  const res = await api.sign({ transaction: new Uint8Array(serialized), wallet: api.wallet, chain: CHAIN_CAIP });
  return res && (res.signature || res);
};

function WalletButton() {
  const { ready, authenticated, login, logout, getAccessToken } = usePrivy();
  const { wallets } = useWallets();
  const { signAndSendTransaction } = useSignAndSendTransaction();
  const [linked, setLinked] = useState(false);
  const address = wallets && wallets.length ? wallets[0].address : null;

  useEffect(() => {
    api.wallet = wallets && wallets.length ? wallets[0] : null;
    api.sign = signAndSendTransaction;
    api.getToken = getAccessToken;
    window.dispatchEvent(new CustomEvent('forageria-wallet', { detail: { address } }));
  }, [address]);

  useEffect(() => {
    if (!authenticated || !address || linked) return;
    (async () => {
      const gameToken = localStorage.getItem(GAME_TOKEN_KEY);
      if (!gameToken) { setLinked(true); return; }
      try {
        const privyToken = await getAccessToken();
        await fetch('/api/wallet/link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gameToken },
          body: JSON.stringify({ privyToken, address }),
        });
        setLinked(true);
      } catch (e) { /* non-fatal */ }
    })();
  }, [authenticated, address, linked]);

  if (!ready) return <button className="wallet-btn" disabled>…</button>;
  if (authenticated && address) {
    return (
      <button className="wallet-btn connected" title={address} onClick={() => { logout(); setLinked(false); }}>
        <span className="dot" /> {short(address)}
      </button>
    );
  }
  return (
    <button className="wallet-btn" onClick={login}><span className="sol" />Connect Wallet</button>
  );
}

function App() {
  return (
    <PrivyProvider
      appId={APP_ID}
      config={{
        appearance: {
          theme: 'light',
          accentColor: '#5bb35a',
          walletChainType: 'solana-only',
          // exactly these 7 Solana wallets (Trust & Nightly also surface via detection)
          walletList: [
            'phantom', 'backpack', 'solflare', 'okx_wallet',
            'coinbase_wallet', 'trust', 'nightly', 'detected_solana_wallets',
          ],
        },
        loginMethods: ['wallet'],
        externalWallets: { solana: { connectors: toSolanaWalletConnectors() } },
        embeddedWallets: { createOnLogin: 'off' },
      }}
    >
      <WalletButton />
    </PrivyProvider>
  );
}

window.ForageriaWallet.mount = (el) => { if (el) createRoot(el).render(<App />); };
