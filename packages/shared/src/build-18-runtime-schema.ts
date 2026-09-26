/** Test-only runtime projection of the Build 18 response roots changed by squad matches.
 *
 * Field membership was checked against df5bce1:packages/shared/src/contract.ts.
 * Existing field descriptors are independently pinned by build-18-wire.test.ts.
 * Use the unchanged current leaf schemas so this projection executes the old
 * refinements (team/slot pairing and distinct team colours) on real payloads.
 * Never import this from production code or use it to weaken the frozen guard.
 */
import { z } from "zod";
import {
  matchCountsSchema, matchDetailSchema, matchPlayerSchema, matchRoleSchema,
  matchSummarySchema, matchViewerSchema, myProfileSchema, publicMatchSchema,
  receivedRatingResultSchema, teamColoursSchema,
} from "./contract";

const { squadId: _squadId, showAsRatingCandidateToViewer: _ratingCandidate, ...oldPlayerShape } = matchPlayerSchema.shape;
const oldPlayer = z.object(oldPlayerShape).refine(
  player => (player.team === null) === (player.lineupSlot === null),
  { message: "Team and lineup slot must be assigned together" },
);

const {
  viewerSquadId: _viewerSquadId, sideSelectionNeeded: _sideSelectionNeeded,
  lineupView: _lineupView, lineupPreferenceRevision: _lineupPreferenceRevision,
  canManageMatch: _canManageMatch, canRespondForAwaySquad: _canRespondForAwaySquad,
  canConvertToInSquad: _canConvertToInSquad, canReportResult: _canReportResult,
  canCorrectResult: _canCorrectResult, canDisputeResult: _canDisputeResult,
  canWithdrawResultDispute: _canWithdrawResultDispute, ...oldViewerShape
} = matchViewerSchema.shape;
const oldViewer = z.object(oldViewerShape);

const {
  title: _title, opponentName: _opponentName, result: _result, squadMatchSettings: _squadMatchSettings,
  invitationState: _invitationState, awaySquad: _awaySquad,
  opponentResponse: _opponentResponse, viewer: _newViewer, ...oldSummaryShape
} = matchSummarySchema.shape;
export const build18MatchSummarySchema = z.object({ ...oldSummaryShape, viewer: oldViewer });

const { preference: _preference, sideSources: _sideSources, view: _view, ...oldLineupShape } = matchDetailSchema.shape.lineup.shape;
export const build18MatchDetailSchema = build18MatchSummarySchema.extend({
  players: z.array(oldPlayer), roles: z.array(matchRoleSchema),
  ratingReceived: receivedRatingResultSchema.nullable(),
  lineup: z.object({ ...oldLineupShape, teamColours: teamColoursSchema }),
  checkInVerificationSkipped: matchDetailSchema.shape.checkInVerificationSkipped,
});

const { guestSquadChoices: _guestSquadChoices, ...oldPublicShape } = publicMatchSchema.shape;
export const build18PublicMatchSchema = z.object({ ...oldPublicShape, counts: matchCountsSchema });

const {
  supportsSquadMatchSettings: _supportsSettings, lineupViewMode: _lineupMode,
  lineupViewRevision: _lineupRevision, allowCrossSquadRatings: _ratingConsent,
  appModeChosen: _appModeChosen,
  ...oldProfileShape
} = myProfileSchema.shape;
export const build18MyProfileSchema = z.object(oldProfileShape);
