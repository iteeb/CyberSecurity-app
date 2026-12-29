export interface ChatSource {
  title: string;
  excerpt?: string;
}

export interface ChatAnswer {
  answer: string;
  sources: ChatSource[];
}
