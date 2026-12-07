export const USAGE: string;

export interface BatchOptions {
    format: "svg" | "pdf" | "png";
    width?: number;
    scale?: number;
    dpi: number;
    gray: boolean;
    style?: string;
    out?: string;
    paths: string[];
}

export function readArgs(args: string[]): BatchOptions;

export function listFigures(
    paths: string[],
    out?: string,
): { input: string; output: string }[];
