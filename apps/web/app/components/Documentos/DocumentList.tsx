import React from "react";
import { Link } from "@tanstack/react-router";
import type { DocumentEntry } from "~/queries/dados.documentos";

interface DocTypeIndicator {
  value: string;
  label: string;
  color: string;
  fontColor: string;
}

interface DocumentsListProps {
  documents: DocumentEntry[];
  docTypes: DocTypeIndicator[];
  searchTerm: string;
}

const highlightText = (text: string, searchTerm: string): React.ReactNode => {
  if (!searchTerm) return text;

  const escaped = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);

  return parts.map((part, index) =>
    regex.test(part) ? (
      <mark key={index} className="bg-yellow-200 px-1 rounded-sm">
        {part}
      </mark>
    ) : (
      part
    ),
  );
};

export const DocumentsList = ({ documents, docTypes, searchTerm }: DocumentsListProps) => {
  return (
    <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
      {documents.map((document) => {
        const indicator = docTypes.find((d) => document.type === d.value);
        return (
          <DocumentCard
            key={document.id}
            document={document}
            indicator={indicator}
            searchTerm={searchTerm}
          />
        );
      })}
    </div>
  );
};

interface ImageWithLinkProps {
  url: string;
  alt: string;
  src: string;
  aspectRatio?: number;
  width?: number;
  target?: "_blank" | "_self";
}

export function ImageWithLink({
  url,
  alt,
  src,
  aspectRatio = 16 / 9,
  width = 400,
  target = "_blank",
}: ImageWithLinkProps) {
  return (
    <Link to={url} target={target}>
      <div className="relative h-0" style={{ paddingBottom: `${100 / aspectRatio}%` }}>
        <img
          className="absolute top-0 left-0 w-full h-full"
          alt={alt}
          src={src}
          width={width}
          height={width / aspectRatio}
        />
      </div>
    </Link>
  );
}

interface DocumentCardProps {
  document: DocumentEntry;
  indicator: DocTypeIndicator | undefined;
  searchTerm: string;
}

const DocumentCard = ({ document, indicator, searchTerm }: DocumentCardProps) => {
  const coverUrl = document.cover?.url;
  const coverAlt =
    document.cover?.alternativeText || document.title || "Capa do documento";

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-lg border bg-white">
      {indicator && indicator.label !== "" ? (
        <div className="absolute top-0 left-0 z-10">
          <DocumentTypeIndicator {...indicator} />
        </div>
      ) : null}
      {coverUrl ? (
        <div className="shrink-0">
          <ImageWithLink
            url={document.url ?? "#"}
            alt={coverAlt}
            src={coverUrl}
            aspectRatio={0.75}
          />
        </div>
      ) : (
        <div className="aspect-[3/4] shrink-0 bg-gray-100" />
      )}
      <DocumentDescription document={document} searchTerm={searchTerm} />
    </div>
  );
};

const DocumentTypeIndicator = ({ label, color, fontColor }: DocTypeIndicator) => {
  return (
    <div
      className="uppercase p-2 rounded-sm bg-green-400 text-base font-semibold truncate"
      style={{
        maxHeight: "50px",
        color: fontColor,
        backgroundColor: color,
        borderRadius: "0 0 15px 0",
        borderBottom: "0 none",
        boxShadow: "0 1px 5px rgba(0, 0, 0, 0.46)",
      }}
    >
      {label}
    </div>
  );
};

interface DocumentDescriptionProps {
  document: DocumentEntry;
  searchTerm: string;
}

const DocumentDescription = ({ document, searchTerm }: DocumentDescriptionProps) => {
  const releaseYear = document.release_date?.slice(0, 4) ?? "";
  return (
    <div className="flex-1 px-4 py-4 sm:py-5 lg:p-6">
      <dl className="pb-2 sm:pb-4">
        <Link to={document.url ?? "#"}>
          <dt className="mt-1 break-words text-lg font-semibold leading-snug text-gray-900 cursor-pointer sm:text-2xl sm:leading-9">
            {highlightText(document.title ?? "", searchTerm)}
            {releaseYear ? ` (${releaseYear})` : ""}
          </dt>
        </Link>
        <dt
          className="mt-1 text-sm text-gray-600"
          style={{
            maxHeight: "100px",
            overflow: "hidden",
            display: "-webkit-box",
            WebkitLineClamp: 6,
            WebkitBoxOrient: "vertical",
          }}
        >
          {highlightText(document.description ?? "", searchTerm)}
        </dt>
      </dl>
    </div>
  );
};
