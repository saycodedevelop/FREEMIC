export declare const LEGAL_PAGES: { privacy: string; terms: string };
export declare function legalHref(target: string): string;
export declare function parseLegal(markdown: string): { code: string; lines: string[] }[];
export declare function renderPart(lines: string[]): { title: string; html: string };
export declare function renderLegal(page: string, markdown?: string): string;
