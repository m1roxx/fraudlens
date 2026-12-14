import type { components } from './schema';

type Schemas = components['schemas'];

export type ErrorBody = Schemas['ErrorBody'];
export type User = Schemas['User'];
export type Role = Schemas['Role'];
export type UserUpdate = Schemas['UserUpdate'];
export type UserRoleUpdate = Schemas['UserRoleUpdate'];
export type LoginRequest = Schemas['LoginRequest'];
export type LoginResponse = Schemas['LoginResponse'];
export type CallLanguage = Schemas['CallLanguage'];
export type Scenario = Schemas['Scenario'];
export type Verdict = Schemas['Verdict'];
export type ReviewStatus = Schemas['ReviewStatus'];
export type ModalityScores = Schemas['ModalityScores'];
export type CallSummary = Schemas['CallSummary'];
export type CallDetail = Schemas['CallDetail'];
export type CallPage = Schemas['CallPage'];
export type TranscriptSegment = Schemas['TranscriptSegment'];
export type ReviewRequest = Schemas['ReviewRequest'];
export type AnalyticsSummary = Schemas['AnalyticsSummary'];
export type ModelId = Schemas['ModelId'];
export type ModelResult = Schemas['ModelResult'];
export type StreamingPoint = Schemas['StreamingPoint'];
export type ExperimentsReport = Schemas['ExperimentsReport'];
export type NotificationKind = Schemas['NotificationKind'];
export type Notification = Schemas['Notification'];
