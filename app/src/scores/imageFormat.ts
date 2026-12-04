/** The system picker may return JPEG bytes while keeping the source HEIC MIME label. */
export function imageMediaType(base64:string):'image/jpeg'|'image/png'|'image/webp'|'image/gif'|null{
 let header:string;try{header=atob(base64.slice(0,16));}catch{return null;}
 if(header.startsWith('\xff\xd8\xff'))return'image/jpeg';
 if(header.startsWith('\x89PNG\r\n\x1a\n'))return'image/png';
 if(header.startsWith('GIF87a')||header.startsWith('GIF89a'))return'image/gif';
 if(header.startsWith('RIFF')&&header.slice(8,12)==='WEBP')return'image/webp';
 return null;
}
