"""Image signature, size and encoding checks for local working files."""
import base64
import unittest
from horsemen_core.gui import ProviderError, decode_image, MAX_IMAGE

PNG = b'\x89PNG\r\n\x1a\n' + b'\x00' * 24
SVG = b'<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><script>alert(1)</script><rect width="4" height="4"/></svg>'
JPG = b'\xff\xd8\xff\xe0' + b'\x00' * 16
GIF = b'GIF89a' + b'\x00' * 10
WEBP = b'RIFF\x10\x00\x00\x00WEBPVP8 ' + b'\x00' * 8
def contents(data, **extra):
    return dict({'type':'file','sha':'e'*40,'size':len(data),'encoding':'base64','content':base64.b64encode(data).decode()}, **extra)

class DecodeTests(unittest.TestCase):
    def test_types_by_extension_and_content(self):
        for path,data,kind in [('a.png',PNG,'image/png'),('a.PNG',PNG,'image/png'),('a.jpg',JPG,'image/jpeg'),('a.jpeg',JPG,'image/jpeg'),
                               ('a.gif',GIF,'image/gif'),('a.webp',WEBP,'image/webp'),('a.svg',SVG,'image/svg+xml'),('a.svg',b'\xef\xbb\xbf<!-- c -->\n<svg/>','image/svg+xml')]:
            self.assertEqual(decode_image(contents(data),path),(kind,data),path)
    def test_rejections(self):
        for path,blob,status in [('a.png',contents(b'GIF89a'),415),('a.gif',contents(PNG),415),('a.svg',contents(b'<html></html>'),415),('a.png',contents(b''),415),
                                 ('a.webp',contents(b'RIFF\x00\x00\x00\x00WAVE'),415),('a.pdf',contents(b'%PDF'),415),
                                 ('a.png',contents(PNG,size=MAX_IMAGE+1),413),('a.png',{'type':'file','size':MAX_IMAGE,'encoding':'none','content':''},413),
                                 ('a.png',{'type':'file','size':10,'encoding':'base64','content':'!bad!'},502),('a.png',{'type':'file','size':10,'encoding':'utf-8','content':'x'},502),
                                 ('a.png',{'type':'dir'},422),('a.png',[],422),('a.png',contents(PNG+b'\x00'*(MAX_IMAGE)),413)]:
            with self.assertRaises(ProviderError,msg=path) as error:decode_image(blob,path)
            self.assertEqual(error.exception.status,status,(path,str(error.exception)))
        with self.assertRaises(ProviderError) as error:decode_image(contents(PNG,size=MAX_IMAGE+1),'a.png')
        self.assertIn('1 MiB',str(error.exception))
