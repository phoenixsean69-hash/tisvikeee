import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {EVIDENCE,normalizeRegistration,evidenceComplete,registrationLines} from './registration-core.js';
export async function makeRegistrationPdf(input,images){
 const d=normalizeRegistration(input);if(!evidenceComplete(images))throw Error('Capture five distinct JPEG evidence photographs.');
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);const navy=rgb(.063,.145,.267),muted=rgb(.28,.36,.46);
 const base=(title,n)=>{const p=pdf.addPage([595,842]);p.drawRectangle({x:0,y:766,width:595,height:76,color:navy});p.drawText('TISVIKE',{x:36,y:803,size:22,font:bold,color:rgb(1,1,1)});p.drawText(title,{x:36,y:781,size:12,font,color:rgb(1,1,1)});p.drawText('Restricted driver enrollment - for authorized verifier review only',{x:36,y:28,size:9,font,color:muted});p.drawText(n+' / 6',{x:526,y:28,size:9,font,color:muted});return p;};
 const p=base('Driver registration',1);let y=738;for(const line of registrationLines(d)){const size=Math.min(12,520*12/Math.max(1,font.widthOfTextAtSize(line,12)));if(size<7)throw Error('A field is too long for the registration template.');p.drawText(line,{x:36,y,size,font,color:navy});y-=29;}
 p.drawText('Declared by applicant. Not proof of identity or ride eligibility.',{x:36,y:y-18,size:10,font,color:muted});
 for(let i=0;i<EVIDENCE.length;i++){const [marker,label]=EVIDENCE[i],page=base(label,i+2),image=await pdf.embedJpg(images[marker].base64);if(!Number.isSafeInteger(image.width)||!Number.isSafeInteger(image.height)||image.width<=0||image.height<=0||Math.max(image.width,image.height)>2400||image.width*image.height>12000000)throw Error('Evidence photo '+(i+1)+' exceeds the verifier resolution limit. Retake the photo.');page.drawText('Evidence type: '+marker,{x:36,y:735,size:12,font:bold,color:navy});const scale=Math.min(523/image.width,650/image.height);const w=image.width*scale,h=image.height*scale;page.drawImage(image,{x:(595-w)/2,y:60+(650-h)/2,width:w,height:h});}
 // Stable template metadata for idempotent retries. Actual submission time is the database timestamp.
 pdf.setCreationDate(new Date('2000-01-01T00:00:00Z'));pdf.setModificationDate(new Date('2000-01-01T00:00:00Z'));
 const bytes=await pdf.save({useObjectStreams:false});if(bytes.length>8388608)throw Error('Registration PDF exceeds 8 MiB. Retake the photos.');return bytes;
}
