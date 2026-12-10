import { Link } from "react-router";
import type { Post } from "../types/post.types";

interface PostCaptionProps extends Pick<Post, "caption" | "mentionedUsers" | "taggedUsers"> {
  className?: string;
}

export default function PostCaption({
  caption, mentionedUsers, taggedUsers, className,
}: PostCaptionProps) {
  const mentions = new Map<string, { id: string }>();
  for (const person of mentionedUsers || []) {
    mentions.set(`@${person.name.toLowerCase()}`, person);
    if (person.username) mentions.set(`@${person.username.toLowerCase()}`, person);
  }

  const tokens = [...mentions.keys()].sort((left, right) => right.length - left.length)
    .map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const mentionsPattern = tokens.length
    ? new RegExp(`((?<![\\p{L}\\p{N}_@])(?:${tokens.join("|")})(?![\\p{L}\\p{N}_@]))`, "giu")
    : null;
  const parts = caption && mentionsPattern ? caption.split(mentionsPattern) : [caption];

  return (
    <>
      {caption && (
        <p className={className}>
          {parts.map((part, index) => {
            const person = index % 2 && part ? mentions.get(part.toLowerCase()) : undefined;
            return person ? (
              <Link key={index} to={`/profile/${person.id}`} className="font-semibold text-[#e02f21] hover:underline">
                {part}
              </Link>
            ) : part;
          })}
        </p>
      )}
      {Boolean(taggedUsers?.length) && (
        <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
          With{" "}
          {taggedUsers?.map((person, index) => (
            <span key={person.id}>
              {index > 0 ? ", " : ""}
              <Link to={`/profile/${person.id}`} className="font-semibold hover:underline">
                {person.name}
              </Link>
            </span>
          ))}
        </p>
      )}
    </>
  );
}
