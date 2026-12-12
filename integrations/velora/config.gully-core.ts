// Config entry for VeloraDEX/paraswap-dex-lib src/dex/pancakeswap-infinity/config.ts (shape read 2026-12-12).
// Addresses: ../facts/gully-core.json. Not submitted; see README.md for the gaps.
// import { DexConfigMap } from "../../types"; import { Network } from "../../constants"; import { DexParams } from "./types";
export const GullyCoreConfig = {
  GullyCore: {
    // Network.BSC
    56: {
      clPoolManager: "0x6d0721230b6bed4bc9eeb65e200b6f90c2c9aee6",
      router: "0x142aeaf5f2c7fd0a1d562a75a977d15a06523673",
      subgraphURL: "", // no Gully Core subgraph exists yet
    },
    // Network.BASE
    8453: {
      clPoolManager: "0x6d0721230b6bed4bc9eeb65e200b6f90c2c9aee6",
      router: "0xf3db66192eb693e7aa579b318fa7629fd258c81d",
      subgraphURL: "",
    },
  },
};
