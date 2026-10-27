export type ReviewStatus = 'unreviewed' | 'attention' | 'resolved';
export interface Camera { id: string; name: string; location: string; kind: 'sample' | 'rtsp'; source: string; status: 'idle' | 'live' | 'paused' | 'error'; error?: string | null; sessionId?: string | null; }
export interface EvidenceFrame { name: string; timestamp?: number; label?: string; url?: string; }
/** 감지 기록. API 명세서의 감지 목록·상세 응답을 화면에서 쓰기 쉽게 옮긴 형태다. */
export interface Incident { id: string; filename: string; location: string; created_at: string; status: ReviewStatus; note: string; thumbnail?: string | null; sessionId?: string | null; action?: {exists: boolean; version: number | null}; analysis: { frames?: EvidenceFrame[]; source?: string; text?: string; description?: string | { text?: string; korean?: string }; event_kind?: string; live?: { config?: { location?: string }; [key: string]: unknown }; [key: string]: unknown }; }
export interface DetectionSettings { roi: [number, number, number, number]; dwell_seconds: number; min_people: number; detect_falls: boolean; detect_presence: boolean; presence_seconds: number; }
export interface Preferences { notifications: boolean; vibration: boolean; readAnswers: boolean; spokenAlerts: boolean; }
export type MonitoringStatus = 'IDLE' | 'PREPARING' | 'RUNNING' | 'PAUSED' | 'STOPPED' | 'ENDED' | 'FAILED';
export interface LiveMetrics { people_in_zone: number | null; inference_ms: number | null; session_detection_count: number | null; }
/** GET /api/mobile/state 의 관제 상태. 분석 전·일시정지·종료의 지표는 null("—"). */
export interface LiveState { status: MonitoringStatus; camera_id: string | null; session_id: string | null; running: boolean; paused: boolean; ended: boolean; error: string | null; error_code: string | null; frame_seq: number; source_time: number; metrics: LiveMetrics; counts: {unreviewed: number; in_progress: number; cameras: number}; detection_revision: number; server_instance_id: string; }
export interface VoiceReply { answer: string; intent: string; records: {id: string; location?: string; created_at?: string; [key: string]: unknown}[]; total?: number; generated: boolean; }
export interface DetectionPage { items: Incident[]; total: number; counts: {all: number; unreviewed: number; in_progress: number; resolved: number}; next_cursor: string | null; }
export const initialDetection: DetectionSettings = {roi: [0,0,1,1], dwell_seconds: 3, min_people: 1, detect_falls: true, detect_presence: true, presence_seconds: 15};
export const initialPreferences: Preferences = {notifications: false, vibration: true, readAnswers: true, spokenAlerts: false};
export const emptyMetrics: LiveMetrics = {people_in_zone: null, inference_ms: null, session_detection_count: null};
export const emptyLive: LiveState = {status: 'IDLE', camera_id: null, session_id: null, running: false, paused: false, ended: false, error: null, error_code: null, frame_seq: 0, source_time: 0, metrics: emptyMetrics, counts: {unreviewed: 0, in_progress: 0, cameras: 0}, detection_revision: 0, server_instance_id: ''};
