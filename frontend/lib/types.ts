/* Types recopiés de backend/app/schemas.py — à tenir alignés avec l'API. */

export type Role = "user" | "admin";
export type UserStatus = "active" | "banned";
export type Difficulty = "easy" | "medium" | "hard" | "insane";

export interface TokenOut {
  access_token: string;
  token_type: string;
}

export interface User {
  id: number;
  username: string;
  email: string;
  points: number;
  role: Role;
  status: UserStatus;
  created_at: string;
  last_login_at: string | null;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  description: string;
  accent: string;
  order_index: number;
}

export interface ChallengeFile {
  id: number;
  original_name: string;
  size: number;
}

export interface Hint {
  id: number;
  cost: number;
  order_index: number;
  revealed: boolean;
  content: string | null;
}

export interface ChallengeListItem {
  id: number;
  slug: string;
  title: string;
  category_id: number;
  category_slug: string;
  category_name: string;
  category_accent: string;
  difficulty: Difficulty;
  points: number;
  author_name: string;
  solved: boolean;
  solve_count: number;
  hint_count: number;
  file_count: number;
  first_blood: string | null;
}

export interface ChallengeDetail extends ChallengeListItem {
  description: string;
  course: string;
  flag_format: string;
  target_type: "file" | "url" | "simulator";
  target_url: string;
  hints: Hint[];
  files: ChallengeFile[];
  attempts_used: number;
  max_attempts: number | null;
  organizer_id: number | null;
  organizer_username: string | null;
}

export interface SubmitResult {
  correct: boolean;
  message: string;
  points_awarded: number;
  already_solved: boolean;
  first_blood: boolean;
  attempts_used: number;
  max_attempts: number | null;
}

export interface MissionFlag {
  format: string;
  points: number;
  target_type: string;
  target_url: string;
  solved: boolean;
  attempts_used: number;
  max_attempts: number;
}

export interface MissionEntry {
  slug: string;
  title: string;
  order: number;
  required: boolean;
  solved: boolean;
  unlocked: boolean;
}

export interface Mission {
  slug: string;
  title: string;
  author_name: string;
  categories: string[];
  description: string;
  challenges: MissionEntry[];
  flag: MissionFlag | null;
}

export interface ScoreboardEntry {
  rank: number;
  user_id: number;
  username: string;
  points: number;
  solved_count: number;
  last_solve_at: string | null;
}

export interface Scoreboard {
  entries: ScoreboardEntry[];
  total_players: number;
  total_challenges: number;
  total_solves: number;
}

export interface ScoreEvolutionSeries {
  user_id: number;
  username: string;
  points: { t: string; score: number }[];
}

export interface Solve {
  challenge_id: number;
  slug: string;
  title: string;
  category: string;
  points: number;
  solved_at: string;
  first_blood: boolean;
}

export interface PlayerStats {
  points: number;
  rank: number | null;
  solved_count: number;
  total_challenges: number;
  hints_unlocked: number;
  hints_cost: number;
  submissions_total: number;
  submissions_correct: number;
  solves: Solve[];
}

export interface Suspect {
  actor: string;
  attempts: number;
  last_at: string;
  last_message: string;
}

export interface AppNotification {
  id: number;
  kind: string; // firstblood | firstblood_watch | announce | info
  title: string;
  message: string;
  link: string;
  read_at: string | null;
  created_at: string;
}

export interface SentNotification {
  created_at: string;
  kind: string;
  title: string;
  message: string;
  link: string;
  recipients: number;
}

export interface Settings {
  challenges_open: boolean;
  registrations_open: boolean;
  scoreboard_public: boolean;
  countdown_target: string | null;
  site_title: string;
  site_subtitle: string;
}

/* ------------------------------- Admin -------------------------------- */

export interface AdminStats {
  users_total: number;
  users_active: number;
  admins_total: number;
  challenges_total: number;
  challenges_active: number;
  categories_total: number;
  solves_total: number;
  submissions_total: number;
  submissions_correct: number;
  success_rate: number;
}

export interface ChallengeAdmin {
  id: number;
  slug: string;
  title: string;
  description: string;
  course: string;
  category_id: number;
  category_name: string;
  difficulty: Difficulty;
  points: number;
  flag: string;
  flag_format: string;
  target_type: "file" | "url" | "simulator";
  target_url: string;
  author_name: string;
  status: "active" | "hidden";
  order_index: number;
  max_attempts: number | null;
  created_at: string;
  solve_count: number;
  files: ChallengeFile[];
  hints: Hint[];
}

export interface ChallengeInput {
  title: string;
  description: string;
  course: string;
  category_id: number;
  difficulty: Difficulty;
  points: number;
  flag: string;
  flag_format: string;
  target_type: "file" | "url" | "simulator";
  target_url: string;
  author_name: string;
  status: "active" | "hidden";
  max_attempts: number | null;
}

export interface CategoryInput {
  slug: string;
  name: string;
  description: string;
  accent: string;
  order_index: number;
}

export interface HintInput {
  content: string;
  cost: number;
  order_index: number;
}

export interface Submission {
  id: number;
  challenge_id: number;
  challenge_title: string;
  challenge_slug: string;
  user_id: number;
  username: string;
  submitted_flag: string;
  correct: boolean;
  submitted_at: string;
}

export interface LogEntry {
  id: number;
  level: string;
  source: string;
  message: string;
  actor: string | null;
  created_at: string;
}

export interface Message {
  message: string;
}

/* ------------------------------ Tickets ------------------------------- */

export interface AdminOption {
  id: number;
  username: string;
}

export interface TicketMessage {
  id: number;
  sender_id: number;
  sender_username: string;
  from_admin: boolean;
  content: string;
  created_at: string;
  has_image: boolean;
  image_name: string | null;
  image_mime: string | null;
}

export interface Ticket {
  id: number;
  challenge_id: number;
  challenge_title: string;
  challenge_slug: string;
  player_id: number;
  player_username: string;
  admin_id: number;
  admin_username: string;
  organizer_display: string;
  status: "open" | "closed";
  created_at: string;
  closed_at: string | null;
  unread: number;
  last_message_at: string | null;
  last_message_excerpt: string;
}

export interface TicketDetail extends Ticket {
  messages: TicketMessage[];
}

export type TicketFilter = "all" | "unread" | "open" | "closed";
