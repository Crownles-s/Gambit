// Retrograde DTM. Canonicalize the strong king by file and rank reflection.
// Each bishop stays on its own square color. A captured bishop leaves a draw.
#include <vector>
#include <queue>
#include <iostream>
#include <algorithm>
#include <cstdlib>
using namespace std;
constexpr int N=16*64*32*32*2;
int x(int s){return s%8;}
int y(int s){return s/8;}
int color(int s){return (x(s)+y(s))&1;}
int dist(int s,int t){return max(abs(x(s)-x(t)),abs(y(s)-y(t)));}
int key(int a,int b,int c,int d,int t){
 int f=(x(a)>3?7:0)^(y(a)>3?56:0);
 a^=f;b^=f;c^=f;d^=f;
 if(color(c))swap(c,d);
 return ((((y(a)*4+x(a))*64+b)*32+c/2)*32+d/2)*2+t;
}
bool hits(int c,int b,int a){
 int u=x(b)-x(c),v=y(b)-y(c);
 if(!u||abs(u)!=abs(v))return false;
 return dist(c,a)+dist(a,b)!=dist(c,b)||(x(a)-x(c))*v!=(y(a)-y(c))*u;
}
int main(){
 vector<vector<int>> prev(N);
 vector<unsigned char> score(N,255),left(N);
 queue<int> q;
 vector<int> king[64],bishop[64];
 for(int s=0;s<64;s++)for(int m=0;m<64;m++){
  if(dist(s,m)==1)king[s].push_back(m);
  if(s!=m&&abs(x(s)-x(m))==abs(y(s)-y(m)))bishop[s].push_back(m);
 }
 for(int a=0;a<32;a++)if(x(a)<4)
 for(int b=0;b<64;b++)if(dist(a,b)>1)
 for(int c=0;c<64;c++)if(!color(c)&&c!=a&&c!=b)
 for(int d=0;d<64;d++)if(color(d)&&d!=a&&d!=b){
  bool check=hits(c,b,a)||hits(d,b,a);
  for(int t=check;t<=1;t++){
   int i=key(a,b,c,d,t);
   score[i]=0;
   auto edge=[&](int j){left[i]++;prev[j].push_back(i);};
   if(t){
    for(int m:king[b])if(dist(a,m)>1){
     if(m==c||m==d)left[i]++;
     else if(!hits(c,m,a)&&!hits(d,m,a))edge(key(a,m,c,d,0));
    }
    if(!left[i]&&check){score[i]=1;q.push(i);}
   }else{
    for(int m:king[a])if(m!=c&&m!=d&&dist(m,b)>1)edge(key(m,b,c,d,1));
    for(int s:{c,d})for(int m:bishop[s])if(m!=a&&m!=b&&hits(s,m,a)&&hits(s,m,b))edge(key(a,b,m,s==c?d:c,1));
   }
  }
 }
 while(!q.empty()){
  int i=q.front();q.pop();
  for(int j:prev[i])if(!score[j]&&(!(j&1)||!--left[j])){
   score[j]=score[i]+1;q.push(j);
  }
 }
 cout.write((char*)score.data(),N);
}
