import type { WaiverCounts } from "@/lib/waiver-approval-lanes";
import type { MappingRelationship, UserRole } from "@prisma/client";
import type { CoverageState } from "@/lib/coverage-state";
import type { SignOffStatus } from "@/lib/mapping-relationship";

/**
 * The serialisable shapes the Framework coverage page passes from the server (`coverage-data.ts`) to its client
 * component. Type-only: nothing here may import server code at runtime.
 */

export type MappedControl = {
  /** The Control Mapping's id (what the PATCH and DELETE routes take). */
  id: string;
  controlId: string;
  code: string;
  title: string;
  coverage: "FULL" | "PARTIAL";
  rationale: string | null;
  /** The person's override of the OSCAL relationship (#472); null = the default of the Coverage (`effectiveRelationship`). */
  relationshipOverride: MappingRelationship | null;
  /** The OSCAL relationship in effect: the override, else the default of the Coverage. */
  relationship: MappingRelationship;
  /** The Framework Owner signed this mapping off as it is now (#472); an unreviewed mapping is left out of the OSCAL Mapping Collection. */
  reviewed: boolean;
  /** A Supplementary Control: one a Framework's authors added to close a gap (it has an origin Framework). */
  supplementary: boolean;
};

export type CoverageRow = {
  id: string;
  code: string;
  section: string;
  title: string;
  /** The Requirement text; the default description of a Supplementary Control created for it. */
  text: string;
  state: CoverageState;
  justification: string | null;
  acceptedBy: string | null;
  /** ISO timestamp. */
  acceptedAt: string | null;
  mappings: MappedControl[];
};

/** A Control of the Control Library, for "Map a Control" and the suggestions. Only sent to those who can curate. */
export type LibraryControl = {
  id: string;
  code: string;
  title: string;
  /** A Supplementary Control (it has an origin Framework): never suggested, but may be picked by hand. */
  supplementary: boolean;
};

export type SwitcherFramework = { id: string; label: string; status: "DRAFT" | "PUBLISHED" };

export type CoverageFramework = {
  id: string;
  name: string;
  version: string;
  status: "DRAFT" | "PUBLISHED";
  isBase: boolean;
  /** Only Strict compliance counts Fulfilled: Waived and Not Applicable get no credit. */
  strict: boolean;
  reviewGroup: string | null;
  /** The Framework Owner (#319); null while the Framework has none. */
  owner: { id: string; name: string } | null;
  /** Systems the acting user can see that have the Framework in scope; null for a Draft (it reaches no System). */
  systems: number | null;
  /**
   * Pending, current and expired Waiver Approvals on this Framework's mapped Controls, over the Systems the acting user can see that
   * have it in scope (#606); null for a Draft. Reported beside the coverage and never part of it or of any compliance figure.
   */
  waiverCounts: WaiverCounts | null;
};

/** One Control mapped to the Framework, and whether its owner marked it first round for the Framework (#319). */
export type FirstRoundControl = { controlId: string; code: string; title: string; marked: boolean };

/** The Framework Owner's sign-off of the Mapping Collection (#472), as the page shows it. */
export type MappingSignOff = {
  status: SignOffStatus;
  /** ISO timestamp and the signer's name (null if that User is gone); null until signed off once. */
  at: string | null;
  by: string | null;
  /** How many of the Framework's Control Mappings are reviewed (exported), of how many there are. */
  reviewed: number;
  total: number;
  /** `canSignOffMappings`: the Framework's owner, on a Published Framework. */
  canSignOff: boolean;
};

export type CoverageView = {
  userId: string;
  role: UserRole;
  roleLabel: string;
  /** `canCurateFramework`: a Compliance Manager, an Admin, or the owner of this non-base Framework (#320): maps, creates Supplementary Controls and accepts gaps. */
  canCurate: boolean;
  framework: CoverageFramework;
  /** A Compliance Manager or an Admin: assigns the Framework Owner. */
  canAssignOwner: boolean;
  /** The Users who may be picked as Framework Owner; empty unless `canAssignOwner`. */
  owners: { id: string; name: string }[];
  /** The Framework's owner, a Compliance Manager or an Admin: marks first-round Controls. Others see them read-only. */
  canMarkFirstRound: boolean;
  /** The Mapping Collection's sign-off (#472). */
  mappingSignOff: MappingSignOff;
  /** Every Control mapped to the Framework, by code. */
  firstRound: FirstRoundControl[];
  /** The Frameworks the acting user can see, for the switcher. */
  frameworks: SwitcherFramework[];
  requirements: CoverageRow[];
  /** The Control Library; empty unless `canCurate`. */
  controls: LibraryControl[];
  /** The section `?section=` asked for, if any (the client checks it exists). */
  initialSection: string | null;
};

/** The ring legend and the stat cards, which are also the filters. */
export type FilterKey = "all" | "COVERED" | "GAP" | "PARTIAL" | "NONE" | "ACCEPTED_GAP";
