// SISPLAN local Windows launcher
package main

import (
	"embed"
	"fmt"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"os/exec"
)

//go:embed dist
var assets embed.FS

func main() {
	mime.AddExtensionType(".js", "text/javascript")
	mime.AddExtensionType(".webmanifest", "application/manifest+json")
	files, _ := fs.Sub(assets, "dist")
	addr := "127.0.0.1:43876"
	listener, err := net.Listen("tcp", addr)
	if err != nil {
		fmt.Println("Puerto ocupado. Cierre la otra instancia.")
		return
	}
	handler := http.StripPrefix("/PRE/", http.FileServer(http.FS(files)))
	fmt.Println("SISPLAN FORESTAL - Mantenga abierta esta ventana. Para salir pulse Ctrl+C.")
	url := "http://" + addr + "/PRE/"
	fmt.Println(url)
	exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	http.Serve(listener, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != addr {
			http.Error(w, "Host inválido", 403)
			return
		}
		handler.ServeHTTP(w, r)
	}))
}
