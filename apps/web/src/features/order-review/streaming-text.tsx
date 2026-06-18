import { useEffect, useRef } from "react";

interface StreamingTextProps {
	className?: string;
	text: string;
}

export function StreamingText({ className = "", text }: StreamingTextProps) {
	const ref = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (ref.current) {
			ref.current.textContent = text;
		}
	}, [text]);

	return (
		<div
			aria-atomic="false"
			aria-live="polite"
			className={`whitespace-pre-wrap text-sm ${className}`}
			ref={ref}
		/>
	);
}
