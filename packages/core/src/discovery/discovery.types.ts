import type { z } from "zod";
import type { discoveryFrontmatterSchema, discoveryProposalSchema, discoverySchema } from "./discovery.schema.ts";

export type Discovery = z.infer<typeof discoverySchema>;
export type DiscoveryEntry = z.infer<typeof discoveryFrontmatterSchema>;
export type DiscoveryProposal = z.infer<typeof discoveryProposalSchema>;
