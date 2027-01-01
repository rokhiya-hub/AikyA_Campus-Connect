// Perspective-correct software rasterizer for browsers without a GPU context.
typedef unsigned int U;
typedef unsigned short S;
typedef struct {float x,y,z,u,v,r,g,b;} V;
typedef struct {float x,y,z,nx,ny,nz,r,g,b,u,v;} Input;
#define MAX 4194304
#define SH 2048
#define SM 12.f
static U pixels[MAX],clouds[512*512];
static float depths[MAX], shadows[SH*SH],mat[64];
static V transformed[65540];
static int W,H,shadow;
static float F, CX, CY, sx,sz,day,twilight;
extern char __heap_base;
U base(){return (U)&__heap_base;}
U out(){return (U)&pixels[0];}
U matrix(){return (U)&mat[0];}
U skybuf(){return (U)&clouds[0];}
static inline float max(float a,float b){return __builtin_fmaxf(a,b);}
static inline float min(float a,float b){return __builtin_fminf(a,b);}
static inline float sat(float a){return min(1,max(0,a));}
static inline float sqrtf(float a){return __builtin_sqrtf(a);}
static inline float sq(float a){return a*a;}
static inline float lerp(float a,float b,float f){return a+(b-a)*f;}
static inline U rgb(float r,float g,float b){
 return 0xff000000u | (U)min(255.f,max(0,r)) | ((U)min(255.f,max(0,g))<<8) | ((U)min(255.f,max(0,b))<<16);
}
static inline V interp(V a,V b,float t){
 return (V){lerp(a.x,b.x,t),lerp(a.y,b.y,t),lerp(a.z,b.z,t),lerp(a.u,b.u,t),lerp(a.v,b.v,t),lerp(a.r,b.r,t),lerp(a.g,b.g,t),lerp(a.b,b.b,t)};
}
void start(int w,int h,float focal,float light,float evening){
 W=w;H=h;F=focal;CX=w*.5f;CY=h*.5f;day=light;twilight=evening; shadow=0;
 for(int i=0;i<w*h;i++)depths[i]=0;
}
void bake(float x,float z){
 shadow=1; sx=x;sz=z;W=H=SH;CX=CY=SH/2;
 for(int i=0;i<SH*SH;i++)shadows[i]=-.5f;
}
static inline V project(V a){
 float iz=1/a.z;
 return (V){CX+a.x*(F*iz),CY-a.y*(F*iz),iz,a.u*iz,a.v*iz,a.r,a.g,a.b};
}
static inline void tri(V a,V b,V c,U *tex,int tw,int th,int mode,float opacity){
 float dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y,det=dx*ey-dy*ex;
 if((!shadow && !(mode&1) && det>=0) || __builtin_fabsf(det)<.005f)return;
 if(a.x<0&&b.x<0&&c.x<0)return;
 if(a.x>=W&&b.x>=W&&c.x>=W)return;
 if(a.y>b.y){V q=a;a=b;b=q;}if(b.y>c.y){V q=b;b=c;c=q;}if(a.y>b.y){V q=a;a=b;b=q;}
 int y0=(int)max(0,min(H,__builtin_ceilf(a.y-.5f))),y1=(int)max(0,min(H,__builtin_ceilf(c.y-.5f)));
 if(y0>=y1)return;
 float ds=(c.x-a.x)/(c.y-a.y),d1=(b.x-a.x)/(b.y-a.y),d2=(c.x-b.x)/(c.y-b.y);
 float inv=1/((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x));
 float mx=(c.y-a.y)*inv,nx=(a.y-b.y)*inv,my=(a.x-c.x)*inv,ny=(b.x-a.x)*inv;
 #define X(k) ((b.k-a.k)*mx+(c.k-a.k)*nx)
 #define Y(k) ((b.k-a.k)*my+(c.k-a.k)*ny)
 float xz=X(z),yz=Y(z),xu=X(u),yu=Y(u),xv=X(v),yv=Y(v),xr=X(r),yr=Y(r),xg=X(g),yg=Y(g),xb=X(b),yb=Y(b);
 for(int y=y0;y<y1;y++){
  float j=y+.5f-a.y;
  float l=a.x+ds*j,r=y+.5f<b.y?a.x+d1*j:b.x+d2*(y+.5f-b.y);
  int low=(int)min(W,max(0,__builtin_ceilf(min(l,r)-.5f))),high=(int)min(W,max(0,__builtin_ceilf(max(l,r)-.5f)));
  int i=y*W+low,stop=y*W+high;
  float k=low+.5f-a.x,z=a.z+xz*k+yz*j;
  if(shadow){for(;i<stop;i++,z+=xz)shadows[i]=max(shadows[i],z);continue;}
  float u=a.u+xu*k+yu*j,v=a.v+xv*k+yv*j;
  float R=a.r+xr*k+yr*j,G=a.g+xg*k+yg*j,B=a.b+xb*k+yb*j;
  for(;i<stop;i++,z+=xz,u+=xu,v+=xv,R+=xr,G+=xg,B+=xb){
    if(z<=depths[i])continue;
    float rr=R,gg=G,bb=B,alpha=opacity;
    if(tex){
      float iz=1/z;
      float fu=u*iz,fv=v*iz;
      int tx=(int)((fu-__builtin_floorf(fu))*tw),ty=(int)((fv-__builtin_floorf(fv))*th);
      U p=tex[(int)min(th-1,ty)*tw+(int)min(tw-1,tx)];
      if((p>>24)<8)continue;
      alpha*=(p>>24)*(1/255.f);
      rr*=(p&255)*(1/255.f);gg*=((p>>8)&255)*(1/255.f);bb*=((p>>16)&255)*(1/255.f);
    }
    if(alpha<.995f&&depths[i]>0){
      U p=pixels[i];rr=lerp(p&255,rr,alpha);gg=lerp((p>>8)&255,gg,alpha);bb=lerp((p>>16)&255,bb,alpha);
    }
    pixels[i]=rgb(rr,gg,bb);
    if(alpha>.5f||!depths[i])depths[i]=z;
  }
 }
}
void draw(Input *verts,int count,U *idx,int num,U *tex,int tw,int th,int mode,float opacity,float spec){
 const float *m=mat+16,*v=mat+32;
 for(int i=0;i<count;i++){
  Input a=verts[i]; V q;
  float x=m[0]*a.x+m[4]*a.y+m[8]*a.z+m[12],y=m[1]*a.x+m[5]*a.y+m[9]*a.z+m[13],z=m[2]*a.x+m[6]*a.y+m[10]*a.z+m[14];
  if(shadow){transformed[i]=(V){(x+.8f*y-sx)*SM+CX,(z-.48f*y-sz)*SM+CY,y}; continue;}
  q.x=v[0]*x+v[4]*y+v[8]*z+v[12];q.y=v[1]*x+v[5]*y+v[9]*z+v[13];q.z=-(v[2]*x+v[6]*y+v[10]*z+v[14]);
  q.u=a.u;q.v=a.v;
  float nx=m[0]*a.nx+m[4]*a.ny+m[8]*a.nz,ny=m[1]*a.nx+m[5]*a.ny+m[9]*a.nz,nz=m[2]*a.nx+m[6]*a.ny+m[10]*a.nz;
  float nl=1/sqrtf(nx*nx+ny*ny+nz*nz+.00001f); nx*=nl;ny*=nl;nz*=nl;
  float diff=max(0,(-.8f*nx+ny+.48f*nz)*.732f);
  float l=.70f+.105f*ny+.37f*diff;
  float glow=0;
  if(spec>.04f){
   float vx=mat[12]-x,vy=mat[13]-y,vz=mat[14]-z;
   float il=1/sqrtf(vx*vx+vy*vy+vz*vz+.0001f);
   vx*=il;vy*=il;vz*=il;float n=nx*vx+ny*vy+nz*vz;
   float ry=2*n*ny-vy,rz=2*n*nz-vz,rx=2*n*nx-vx;
   float d=sat((-.8f*rx+ry+.48f*rz)*.732f);
   glow=spec*(224*sq(sq(sq(sq(sq(d)))))+65*sat(ry*3)+85*sq(1-sat(n)));
   l+=.13f*spec;
  }
  if(mode&2){q.r=a.r;q.g=a.g;q.b=a.b;}
  else{
   q.r=(a.r*(l+.038f*diff)+glow)*(.39f+.61f*day+.22f*twilight);
   q.g=(a.g*l+glow)*(.49f+.51f*day+.025f*twilight);
   q.b=(a.b*(l+.07f-.17f*diff)+glow*1.1f)*(.70f+.30f*day-.17f*twilight);
  }
  transformed[i]=q;
 }
 for(int i=0;i<num;i+=3){
  V a=transformed[idx[i]],b=transformed[idx[i+1]],c=transformed[idx[i+2]];
  if(shadow){tri(a,b,c,0,0,0,1,1);continue;}
  if(a.z<.16f&&b.z<.16f&&c.z<.16f)continue;
  if(a.z>.16f&&b.z>.16f&&c.z>.16f)tri(project(a),project(b),project(c),tex,tw,th,mode,opacity);
  else {
    V ar[3]={a,b,c},cl[5];int n=0;
    for(int t=0;t<3;t++){
     V u=ar[t],w=ar[(t+1)%3];
     if(u.z>.16f)cl[n++]=u;
     if((u.z>.16f)!=(w.z>.16f))cl[n++]=interp(u,w,(.16f-u.z)/(w.z-u.z));
    }
    for(int t=2;t<n;t++)tri(project(cl[0]),project(cl[t-1]),project(cl[t]),tex,tw,th,mode,opacity);
  }
 }
}
static inline float shade(int index,float y){return shadows[index]>y+.12f?1:0;}
void finish(){
 float ifoc=1/F,ox=mat[12],oy=mat[13],oz=mat[14];
 float hr=47+165*day+76*twilight,hg=66+165*day+9*twilight,hb=107+141*day-50*twilight;
 float sr=9+54*day+58*twilight,sg=18+142*day-6*twilight,sb=55+174*day-18*twilight;
 int i=0;
 for(int j=0;j<H;j++){
  float h=(CY-j-.5f)*ifoc;
  float qx=mat[4]*h-mat[8],qy=mat[5]*h-mat[9],qz=mat[6]*h-mat[10];
  for(int k=0;k<W;k++,i++){
   float t=(k+.5f-CX)*ifoc,dx=qx+mat[0]*t,dy=qy+mat[1]*t,dz=qz+mat[2]*t;
   if(depths[i]<=0){
    float il=1/sqrtf(1+h*h+t*t),a=dy*il;
    float f=sat(a*2.05f),sun=sat((-.8f*dx+dy+.48f*dz)*il*.732f);
    float s=sq(sq(sq(sq(sun)))),g=(s*58+sq(sq(sq(sq(s))*s))*198+sq(sun)*19)*day;
    float coord=105/max(.018f,dy);
    int u=((int)(dx*coord+8192))&511,v=((int)(dz*coord+8192))&511;
    float cl=(clouds[(v<<9)+u]&255)*.0038f*sat(a*7);
    f=1-sq(1-f);
    pixels[i]=rgb(lerp(lerp(hr,sr,f),hr+58,cl)+g,lerp(lerp(hg,sg,f),hg+34,cl)+g,lerp(lerp(hb,sb,f),hb+13,cl)+g);
    continue;
   }
   float dep=1/depths[i];
   float y=oy+dy*dep;
   float px=(ox+dx*dep+.8f*y-sx)*SM+SH*.5f-.5f,pz=(oz+dz*dep-.48f*y-sz)*SM+SH*.5f-.5f;
   float s=0;
   if(px>0&&px<SH-2&&pz>0&&pz<SH-2){
     int u=(int)px,v=(int)pz,ix=v*SH+u;
     s=lerp(lerp(shade(ix,y),shade(ix+1,y),px-u),lerp(shade(ix+SH,y),shade(ix+SH+1,y),px-u),pz-v)*sat((80-max(__builtin_fabsf(px-1024),__builtin_fabsf(pz-1024))/SM)/11);
   }
   U p=pixels[i];float fog=sat((dep-13)*.00168f);fog=fog*(.40f+fog*1.9f);
   fog=sat(fog);
   pixels[i]=rgb(lerp((p&255)*(1-s*.4f),hr,fog),lerp(((p>>8)&255)*(1-s*.34f),hg,fog),lerp(((p>>16)&255)*(1-s*.22f),hb,fog));
  }
 }
}
