export type ReviewStatus = 'unreviewed' | 'attention' | 'resolved';
export interface Camera { id: string; name: string; location: string; kind: 'sample' | 'rtsp'; source: string; status: 'idle' | 'live' | 'paused' | 'error'; error?: string | null; }
export interface EvidenceFrame { name: string; timestamp?: number; label?: string; }
export interface Incident { id: string; filename: string; location: string; created_at: string; status: ReviewStatus; note: string; analysis: { frames?: EvidenceFrame[]; source?: string; text?: string; description?: string | { text?: string; korean?: string }; event_kind?: string; live?: { config?: { location?: string }; [key: string]: unknown }; [key: string]: unknown }; }
export interface DetectionSettings { roi: [number, number, number, number]; dwell_seconds: number; min_people: number; detect_falls: boolean; detect_presence: boolean; presence_seconds: number; }
export interface Preferences { notifications: boolean; vibration: boolean; readAnswers: boolean; spokenAlerts: boolean; }
export interface LiveResult { width: number; height: number; inference_ms: number; detections: {label: string; score: number; box: number[]}[]; rule?: {people_in_zone?: number; elapsed?: number; state?: string}; events?: {id?: string; event_id?: string; kind?: string; [key: string]: unknown}[]; [key: string]: unknown; }
export interface LiveState { camera_id: string | null; session_id: string | null; running: boolean; paused: boolean; ended: boolean; error: string | null; frame_seq: number; source_time: number; result: LiveResult | null; }
export interface VoiceReply { answer: string; intent: string; records: {id: string; location?: string; created_at?: string; [key: string]: unknown}[]; total?: number; generated: boolean; }
export const initialDetection: DetectionSettings = {roi: [0,0,1,1], dwell_seconds: 3, min_people: 1, detect_falls: true, detect_presence: true, presence_seconds: 15};
export const initialPreferences: Preferences = {notifications: false, vibration: true, readAnswers: true, spokenAlerts: false};
export const emptyLive: LiveState = {camera_id: null,session_id: null,running: false,paused: false,ended: false,error: null,frame_seq: 0,source_time: 0,result: null};
