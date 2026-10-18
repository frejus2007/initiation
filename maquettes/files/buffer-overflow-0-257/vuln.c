
#include <stdio.h>

static void win(void) {
    puts("PGH{debordement_tampon}");
}

struct session {
    char name[64];
    volatile int admin;
};

int main(void) {
    struct session s;
    s.admin = 0;
    puts("Entrez votre nom :");
    fflush(stdout);
    scanf("%s", s.name);
    if (s.admin == 0x41424344) {
        win();
    } else {
        puts("Acces refuse.");
    }
    return 0;
}
