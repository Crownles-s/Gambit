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
 }
}
