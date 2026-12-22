// Enumerate strong king, lone king, slider and side to move. Flood backwards
// from mate, shortest win first. Any escape to bare kings stays a draw.
#include <algorithm>
#include <cstdlib>
#include <iostream>
#include <queue>
#include <vector>
using namespace std;
constexpr int N=64*64*64*2;
int x(int a){return a%8;}
int y(int a){return a/8;}
int dist(int a,int b){return max(abs(x(a)-x(b)),abs(y(a)-y(b)));}
int key(int a,int b,int s,int t){return ((a*64+b)*64+s)*2+t;}
bool queen;
bool attacks(int s,int b,int a){
 int dx=x(b)-x(s),dy=y(b)-y(s);
 if(dx && dy && !(queen && abs(dx)==abs(dy)))return false;
 return dist(s,a)+dist(a,b)!=dist(s,b) ||
   (x(a)-x(s))*dy!=(y(a)-y(s))*dx;
}
int main(){
 vector<vector<unsigned char>> tables;
 for(int q=0;q<2;q++){
  queen=q;
  vector<vector<int>> parents(N);
  vector<int> left(N);
  vector<unsigned char> score(N,255);
  queue<int> ready;
  for(int a=0;a<64;a++)for(int b=0;b<64;b++)for(int s=0;s<64;s++){
   if(dist(a,b)<2||s==a||s==b)continue;
   bool check=attacks(s,b,a);
   for(int t=check;t<2;t++){
    int i=key(a,b,s,t);
    score[i]=0;
    auto edge=[&](int j){left[i]++; parents[j].push_back(i);};
    for(int m=0;m<64;m++){
     if(t){
      if(dist(b,m)!=1||dist(m,a)<2)continue;
      if(m==s)left[i]++;
      else if(!attacks(s,m,a))edge(key(a,m,s,0));
     }else{
      if(dist(a,m)==1&&m!=s&&dist(m,b)>1)edge(key(m,b,s,1));
      if(m!=a&&m!=s&&m!=b&&attacks(s,m,a)&&attacks(s,m,b))edge(key(a,b,m,1));
     }
    }
    if(check&&!left[i]){score[i]=1;ready.push(i);}
   }
  }
  while(!ready.empty()){
   int i=ready.front();ready.pop();
   for(int j:parents[i])if(!score[j]&&(!(j%2)||!--left[j])){
    score[j]=score[i]+1;ready.push(j);
   }
  }
  cout.write(reinterpret_cast<char*>(score.data()),N);
  tables.push_back(score);
 }
 // KPK with a white pawn. Solve one square at a time, from rank 7
 // down. A push into a known win resets the clock and seeds DTZ=1.
 vector<unsigned char> score(N,255);
 for(int s=55;s>=8;--s){
  vector<vector<int>> parents(8192);
  vector<int> left(8192);
  queue<int> ready;
  auto pawn=[s](int m){return y(m)==y(s)+1 && abs(x(m)-x(s))==1;};
  auto local=[](int a,int b,int t){return (a*64+b)*2+t;};
  auto global=[s](int i){return key(i/128,i/2%64,s,i%2);};
  for(int a=0;a<64;a++)for(int b=0;b<64;b++){
   if(dist(a,b)<2||s==a||s==b)continue;
   for(int t=pawn(b);t<2;t++){
    int i=local(a,b,t);
    score[global(i)]=0;
    auto edge=[&](int j){left[i]++;parents[j].push_back(i);};
    for(int m=0;m<64;m++){
     if(t){
      if(dist(b,m)!=1||dist(m,a)<2||pawn(m))continue;
      if(m==s)left[i]++;
      else edge(local(a,m,0));
     }else if(dist(a,m)==1&&m!=s&&dist(m,b)>1)edge(local(m,b,1));
    }
    if(!t)for(int m=s+8;m<=s+(y(s)==1?16:8);m+=8){
     if(m==a||m==b)break;
     int j=key(a,b,m,1);
     if(y(m)==7 ? (tables[0][j]||tables[1][j]) : score[j]){
      score[global(i)]=2;ready.push(i);break;
     }
    }
   }
  }
  while(!ready.empty()){
   int i=ready.front();ready.pop();
   for(int j:parents[i])if(!score[global(j)]&&(!(j%2)||!--left[j])){
    score[global(j)]=score[global(i)]+1;ready.push(j);
   }
  }
 }
 cout.write(reinterpret_cast<char*>(score.data()),N);
}
